import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const HERE = import.meta.dirname;
// Lives under the home folder on purpose: the agent cannot read it, and it holds the fix and the graded tests.
export const CACHE = path.join(HERE, ".cache");
export const sha = (s) => createHash("sha256").update(s).digest("hex");
/** The pinned Claude Code. An older one does not know the new model and gives it a smaller output limit. */
export const CLAUDE = path.join(CACHE, "cli/node_modules/.bin/claude");
export const cacheOf = (task) => path.join(CACHE, task.id.replace(/\W+/g, "_"));

/** `tasks` are the study; `reserve` holds spare tasks, none at the moment. */
export async function loadTasks({ reserve = false } = {}) {
  const f = JSON.parse(await readFile(path.join(HERE, "tasks.json"), "utf8"));
  return reserve ? [...f.tasks, ...f.reserve] : f.tasks;
}

export function exec(cmd, args, { cwd, env, timeoutMs = 60_000, input = "" } = {}) {
  return new Promise((resolve) => {
    // Own process group, so a timeout also stops whatever the agent started.
    const child = spawn(cmd, args, { cwd, env, detached: true });
    let stdout = "", stderr = "", timedOut = false;
    const kill = () => { try { process.kill(-child.pid, "SIGKILL"); } catch {} };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: String(e), timedOut }); });
    child.on("close", (code) => { clearTimeout(timer); kill(); resolve({ code, stdout, stderr, timedOut }); });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

export async function must(cmd, args, opts) {
  const r = await exec(cmd, args, opts);
  if (r.code !== 0) throw new Error(`${cmd} ${args.slice(0, 4).join(" ")} failed: ${(r.stderr || r.stdout).slice(-600)}`);
  return r.stdout;
}

export const tempDir = async (tag) => realpath(await mkdtemp(path.join(tmpdir(), `harnessrot-${tag}-`)));
export const exists = (p) => lstat(p).then(() => true, () => false);
/** Copy-on-write clone on APFS, so a node_modules copy costs almost nothing. */
export const clone = (from, to) => must("cp", ["-cRp", from, to], { timeoutMs: 180_000 });

/** Runs third-party code: no home folder, writes only inside `dir`, and no network unless `net`. */
export function sandboxed(args, { cwd, dir, net = false, env = {}, timeoutMs }) {
  const profile = `(version 1)(allow default)(deny file-read* (subpath "/Users"))(allow file-read-metadata (subpath "/Users"))
(deny file-write*)(allow file-write* (subpath "${dir}") (subpath "/dev"))` + (net
    ? `(allow file-write* (subpath "/private/tmp/pnpm-store-operation-locks-${process.getuid()}"))`
    : `(deny network*)(allow network* (local ip "localhost:*"))(allow network-outbound (remote ip "localhost:*"))(allow network* (local unix-socket))(allow network-outbound (remote unix-socket))`);
  return exec("sandbox-exec", ["-p", profile, ...args], { cwd, timeoutMs, env: { ...baseEnv(dir), ...env } });
}

/** pnpm would otherwise try to download the version each repository pins. */
export const pnpmEnv = { pnpm_config_manage_package_manager_versions: "false", pnpm_config_pm_on_fail: "ignore", npm_config_update_notifier: "false" };
export const nodePath = () => `${path.dirname(process.execPath)}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`;
const baseEnv = (dir) => ({ PATH: nodePath(), HOME: path.join(dir, "home"), TMPDIR: path.join(dir, "tmp"), LANG: "en_US.UTF-8", CI: "1", TZ: "UTC", NO_COLOR: "1", ...pnpmEnv });

// Instructions written for coding agents. `.agents/plugins` and `.mcp.json` stay: in one
// repository they are part of the product, and the agent runs with --strict-mcp-config anyway.
const RULE_FILE = /^(CLAUDE(\.local)?\.md|AGENTS(\.override)?\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|\.clinerules|copilot-instructions\.md)$/;
const RULE_DIR = /(^|\/)(\.claude|\.cursor|\.codex|\.gemini|\.windsurf|\.clinerules|\.agents\/(skills|rules)|\.github\/(instructions|prompts))$/;

/** Removes the repository's own agent instructions, so every arm starts without any. Returns what it removed. */
export async function stripAgentFiles(root, rel = "") {
  const removed = [];
  for (const e of await readdir(path.join(root, rel), { withFileTypes: true })) {
    const p = path.posix.join(rel, e.name);
    if (e.name === ".git" || e.name === "node_modules") continue;
    if (e.isDirectory() ? RULE_DIR.test(p) : RULE_FILE.test(e.name) || RULE_DIR.test(p)) {
      await rm(path.join(root, p), { recursive: true, force: true });
      removed.push(e.isDirectory() ? p + "/" : p);
    } else if (e.isDirectory()) removed.push(...await stripAgentFiles(root, p));
  }
  return removed;
}

const GIT = ["-c", "user.name=study", "-c", "user.email=study@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null",
  "-c", "core.quotepath=off", "-c", "core.logAllRefUpdates=false", "-c", "core.autocrlf=false", "-c", "gc.auto=0"];
const gitEnv = { PATH: nodePath(), HOME: "/var/empty", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
export const git = (args, opts = {}) => must("git", [...GIT, ...args], { env: gitEnv, timeoutMs: 120_000, ...opts });

/** What the agent is asked. The same text in every arm. */
export async function promptFor(task) {
  const issue = JSON.parse(await readFile(path.join(cacheOf(task), "issue.json"), "utf8"));
  if (sha(issue.title + "\n" + issue.body) !== task.issueSha256) throw new Error(task.id + ": the issue text changed");
  const runner = task.testCommands[0].run[0];
  const example = runner === "vitest" ? "npx vitest run path/to/file.test.ts" : "npx jest path/to/file.test.ts";
  return `Fix this issue in the repository.\n\n# ${issue.title}\n\n${issue.body}\n\n---\nDependencies are installed and there is no network. Tests run with ${runner}, for example \`${example}\` from the folder of the package that owns the file.\n`;
}

/** A fresh copy with one commit: no history, no remote, nothing from the fix. */
export async function createWorkspace(task, rules) {
  const parent = await tempDir("work"), dir = path.join(parent, "repo"), cache = cacheOf(task);
  try {
    await clone(path.join(cache, "base"), dir);
    await clone(path.join(cache, "git"), path.join(dir, ".git"));
    if (rules) {
      await writeFile(path.join(dir, "CLAUDE.md"), rules);
      await git(["add", "-f", "CLAUDE.md"], { cwd: dir });
      await git(["commit", "-q", "--amend", "-m", "Initial commit"], { cwd: dir });
    }
    return dir;
  } catch (e) { await dropWorkspace(dir); throw e; }
}
/** Deletes a temporary folder even if a test left it read-only or a killed process is still writing. Never stops the study. */
export async function remove(dir) {
  const gone = () => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).then(() => true, () => false);
  if (await gone()) return;
  await exec("chmod", ["-R", "u+rwX", dir]);
  if (!(await gone())) console.log(`could not delete ${dir}`);
}
export const dropWorkspace = (dir) => remove(path.dirname(dir));

const TEST = /(^|\/)(tests?|__tests__|spec|e2e|__snapshots__|fixtures?|__fixtures__|__mocks__)\/|\.(test|spec|test-d|cy)\.[cm]?[jt]sx?$|\.snap$/i;
const CODE = /\.[cm]?[jt]sx?$|\.(vue|svelte)$/;
export const kindOf = (f) => (TEST.test(f) ? "test" : CODE.test(f) ? "source" : "other");

/** Compares the workspace with the base commit through a git folder the agent never touched. */
async function changesIn(task, workspace, scratch) {
  const gitDir = path.join(scratch, "git");
  await clone(path.join(cacheOf(task), "git"), gitDir);
  const at = (...a) => git([`--git-dir=${gitDir}`, `--work-tree=${workspace}`, ...a], { cwd: workspace });
  await at("add", "-A", "--", ".", ":(exclude)CLAUDE.md");
  const out = await at("diff", "--cached", "--numstat", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", "HEAD");
  return out.split("\0").filter(Boolean).map((l) => {
    const [added, removed, ...file] = l.split("\t");
    return { file: file.join("\t"), added: Number(added) || 0, removed: Number(removed) || 0 };
  });
}

// The grader keeps the original versions of these, so a run cannot pass by changing how tests run.
const PINNED = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lock|(vitest|vite|jest)[\w.-]*\.config\.[cm]?[jt]s|vitest\.workspace\.[cm]?[jt]s|\.npmrc)$/;

/** Runs the pull request's tests on a clean copy that receives only the agent's changes. */
export async function grade(task, workspace) {
  const scratch = await tempDir("grade"), cache = cacheOf(task), repo = path.join(scratch, "repo");
  try {
    const changes = await changesIn(task, workspace, scratch);
    await clone(path.join(cache, "base"), repo);
    await Promise.all(["home", "tmp"].map((d) => mkdir(path.join(scratch, d))));
    for (const { file } of changes) {
      if (PINNED.test(file)) continue;
      const from = path.join(workspace, file), to = path.join(repo, file);
      const stat = await lstat(from).catch(() => null);
      await rm(to, { recursive: true, force: true });
      if (!stat?.isFile()) continue; // deleted, or a link that could point anywhere
      await mkdir(path.dirname(to), { recursive: true });
      await cp(from, to);
    }
    await must("cp", ["-R", path.join(cache, "tests") + "/.", repo]);
    const runs = [];
    for (const { cwd, run: [bin, ...args] } of task.testCommands) {
      const at = path.join(repo, cwd);
      const file = [at, repo].map((d) => path.join(d, "node_modules/.bin", bin));
      const cmd = (await exists(file[0])) ? file[0] : file[1];
      // Generous on purpose: the slowest suite takes 100 seconds alone and more than 180 on a busy machine.
      runs.push(await sandboxed([cmd, ...args], { cwd: at, dir: scratch, timeoutMs: 600_000 }));
    }
    const sum = (kind, k) => changes.filter((c) => kindOf(c.file) === kind).reduce((s, c) => s + c[k], 0);
    return {
      testsPass: runs.every((r) => r.code === 0),
      lines: Object.fromEntries(["source", "test", "other"].map((k) => [k, { added: sum(k, "added"), removed: sum(k, "removed") }])),
      changed: changes.map((c) => c.file),
      outOfScope: changes.filter((c) => kindOf(c.file) === "source" && !task.source.includes(c.file)).map((c) => c.file),
      output: runs.map((r) => r.stdout + r.stderr).join("\n").slice(-4000),
    };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
