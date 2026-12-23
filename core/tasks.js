// Turns commits of the user's own repository into tasks: the code before the commit, a prompt, and the commit's tests as hidden grader.
import { cp, lstat, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { clone, exec, exists, killLeftovers, must, remove, sandboxed, sha, storeDir, tempDir } from "./sandbox.js";

const TEST = /(^|\/)(tests?|__tests__|specs?|e2e|testdata|__snapshots__|fixtures?|__fixtures__|__mocks__)\/|\.(test|spec|test-d|cy)\.[cm]?[jt]sx?$|_(test|spec)\.\w+$|(^|\/)(test_[^/]+|conftest)\.py$|(Test|Tests|Spec)\.(java|kt|cs|php|swift|scala)$|\.snap$/;
const CODE = /\.([cm]?[jt]sx?|vue|svelte|astro|py|go|rs|rb|java|kt|kts|cs|php|swift|scala|c|cc|cpp|h|hpp|m|mm|ex|exs|clj|dart|lua|sh|sql|css|scss|html)$/;
const RUNNABLE = /\.(test|spec)\.[cm]?[jt]sx?$|_(test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|(Test|Tests|Spec)\.(java|kt|cs|php|swift|scala)$|(^|\/)(tests?|__tests__)\/[^/]+\.[cm]?[jt]sx?$/;
export const kindOf = (f) => (TEST.test(f) ? "test" : CODE.test(f) ? "source" : "other");
export const isTestFile = (f) => RUNNABLE.test(f) && !/(^|\/)(fixtures?|__fixtures__|__mocks__|__snapshots__|testdata)\//.test(f) && !/\.d\.ts$/.test(f);
// The grader keeps the original version of these, so a run cannot pass by changing how the tests run.
const PINNED = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|bun\.lockb?|(vitest|vite|jest|babel)[\w.-]*\.(config|setup|workspace)\.([cm]?[jt]s|json)|\.babelrc[\w.]*|bunfig\.toml|(GNU)?[Mm]akefile|[Jj]ustfile|\.mocharc\.\w+|\.npmrc|pytest\.ini|tox\.ini|setup\.cfg|pyproject\.toml|conftest\.py|go\.(mod|sum)|Cargo\.(toml|lock)|Gemfile(\.lock)?|\.rspec)$/;

const RULE_FILE = /^(CLAUDE(\.local)?\.md|AGENTS(\.override)?\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|\.clinerules|copilot-instructions\.md)$/i;
const RULE_DIR = /(^|\/)(\.claude|\.cursor|\.codex|\.gemini|\.windsurf|\.clinerules|\.agents\/(skills|rules)|\.github\/(instructions|prompts))$/;

const GIT = ["-c", "user.name=harnessrot", "-c", "user.email=harnessrot@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
  "-c", "core.quotepath=off", "-c", "core.logAllRefUpdates=false", "-c", "core.autocrlf=false", "-c", "gc.auto=0"];
const gitEnv = () => ({ PATH: process.env.PATH, HOME: "/var/empty", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" });
export const git = (cwd, args, env = {}) => must("git", [...GIT, ...args], { cwd, env: { ...gitEnv(), ...env }, timeoutMs: 120_000 });

/** Removes the instructions for coding agents that the repository ships, so that every arm starts without any. */
async function stripAgentFiles(root, rel = "") {
  for (const e of await readdir(path.join(root, rel), { withFileTypes: true })) {
    const p = path.posix.join(rel, e.name);
    if (e.name === ".git" || e.name === "node_modules") continue;
    if (e.isDirectory() ? RULE_DIR.test(p) : RULE_FILE.test(e.name) || RULE_DIR.test(p)) await rm(path.join(root, p), { recursive: true, force: true });
    else if (e.isDirectory()) await stripAgentFiles(root, p);
  }
}

/** The commit message as a request, without trailers, or "" if it says nothing. */
export function promptFrom(message) {
  let text = message.replace(/^(Co-authored-by|Signed-off-by|Reviewed-by|Acked-by|Change-Id|Closes-issue)\s*:.*$/gim, "").replace(/^.*Generated with \[?Claude Code.*$/gim, "").trim();
  if (/^Merge (pull request|branch|remote-tracking|tag|commit)\b/.test(text)) text = text.split("\n").slice(1).join("\n").trim();
  const [subject, ...body] = text.split("\n");
  return [subject.replace(/\s*\(#\d+\)$/, ""), ...body].join("\n").trim();
}

/** Newest commits of the current branch that change both code and tests, and are small enough for one run. */
export async function findCommits(root, { scan = 500 } = {}) {
  const log = await git(root, ["log", "--first-parent", "-m", "--no-renames", "--numstat", "-n", String(scan), "--format=%x01%H%x02%P%x02%B%x02"]);
  const out = [];
  for (const entry of log.split("\x01").slice(1)) {
    const [commit, parents, message, stat] = entry.split("\x02");
    const files = stat.trim().split("\n").filter(Boolean).map((l) => { const [added, , ...f] = l.split("\t"); return { file: f.join("\t"), added: Number(added) || 0 }; });
    const source = files.filter((f) => kindOf(f.file) === "source"), prompt = promptFrom(message), lines = source.reduce((s, f) => s + f.added, 0);
    if (!parents || !prompt || /^(revert|release|bump|version packages|chore\(release\)|v?\d+\.\d+\.\d+)\b/i.test(prompt)) continue;
    if (!files.some((f) => isTestFile(f.file)) || !source.length || source.length > 8 || files.length > 30 || lines < 2 || lines > 200) continue;
    out.push({ commit, prompt });
  }
  return out;
}

const has = (root, f) => exists(path.join(root, f));
/** The commands that most projects use. Null when it cannot tell. */
export async function guessCommands(root, pkg) {
  const deps = { ...pkg?.devDependencies, ...pkg?.dependencies }, script = pkg?.scripts?.test ?? "";
  const test = deps.vitest ? "npx vitest run {files}" : deps.jest || /\bjest\b/.test(script) ? "npx jest {files}" : deps.mocha ? "npx mocha {files}"
    : /node\s.*--test\b/.test(script) ? "node --test {files}" : /\bbun test\b/.test(script) ? "bun test {files}" : null;
  const setup = await has(root, "pnpm-lock.yaml") ? "pnpm install --frozen-lockfile" : await has(root, "package-lock.json") ? "npm ci" : await has(root, "yarn.lock") ? "yarn install --frozen-lockfile"
    : await has(root, "bun.lock") || await has(root, "bun.lockb") ? "bun install --frozen-lockfile" : pkg && Object.keys(deps).length ? "npm install --no-package-lock" : "";
  return { test, setup };
}

export const testCommand = (test, files) => test.replaceAll("{files}", files.map((f) => `'${f.replaceAll("'", "'\\''")}'`).join(" "));
const folderOf = (task) => path.join(storeDir(), "tasks", task.id);
export const taskId = (config, t) => sha(JSON.stringify(["v2", t.commit, t.test ?? config.test, config.setup])).slice(0, 16);

/**
 * Builds the starting point of a task and proves that the tests can grade it: they fail before the commit and pass
 * after it, twice. Returns { files, tryable } or { bad: reason }. Only a good task is kept: a bad one can be the fault of
 * something that the user fixes later.
 */
export async function prepare(root, task, config, tools) {
  const out = folderOf(task), marker = path.join(out, "ready.json");
  if (await exists(marker)) return JSON.parse(await readFile(marker, "utf8"));
  const parent = await git(root, ["rev-parse", "--verify", "-q", task.commit + "^1^{commit}"]).catch(() => null);
  if (!parent) return { bad: "the commit, or the one before it, is not in this repository" };
  await remove(out);
  await mkdir(out, { recursive: true });
  const base = path.join(out, "base"), scratch = await tempDir("prep");
  const checkout = async (commit, to, files) => {
    const env = { GIT_INDEX_FILE: path.join(scratch, sha(to).slice(0, 8)) };
    await mkdir(to);
    await git(root, ["read-tree", commit], env);
    await git(root, ["checkout-index", "-f", `--prefix=${to}/`, ...(files ? ["--", ...files] : ["-a"])], env);
  };
  const reject = async (r) => { await remove(out); return r; };
  try {
    const changed = (await git(root, ["diff-tree", "-r", "--no-commit-id", "--name-status", "--no-renames", "-z", parent.trim(), task.commit])).split("\0");
    const kept = changed.filter((_, i) => i % 2 && changed[i - 1] !== "D"), tests = kept.filter((f) => kindOf(f) === "test"), files = tests.filter(isTestFile);
    if (!files.length) return await reject({ bad: "the commit adds or changes no test file" });
    await checkout(parent.trim(), base);
    await checkout(task.commit, path.join(out, "tests"), tests);
    await stripAgentFiles(base);
    await git(base, ["init", "-q"]);
    await writeFile(path.join(base, ".git/info/exclude"), "node_modules\n.venv\n__pycache__\n");
    await git(base, ["add", "-A", "-f", "."]);
    await git(base, ["commit", "-q", "--allow-empty", "-m", "Initial commit"]);
    if (config.setup) {
      const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ...env } = process.env;
      await must("/bin/sh", ["-c", config.setup], { cwd: base, env: { ...env, CI: "1" }, timeoutMs: 900_000 });
      // Files that the setup writes and git does not ignore belong to the starting point, not to the agent.
      await git(base, ["add", "-A"]);
      await git(base, ["commit", "-q", "--amend", "--allow-empty", "-m", "Initial commit"]);
    }
    // What an agent could run to test itself: the older versions of these tests, or their neighbors.
    const before = [], near = path.dirname(files[0]);
    for (const f of files) if (await exists(path.join(base, f))) before.push(f);
    const neighbors = (await readdir(path.join(base, near)).catch(() => [])).map((f) => path.posix.join(near, f)).filter((f) => isTestFile(f) && !before.includes(f)).slice(0, 3);
    const ready = { files, tryable: [before, ...neighbors.map((f) => [f])].filter((l) => l.length) };
    // The solution is graded exactly like the work of an agent: only the files that git sees as changed count.
    const fix = path.join(scratch, "fix/repo");
    await mkdir(path.dirname(fix));
    await clone(base, fix);
    const source = kept.filter((f) => !RULE_FILE.test(path.basename(f)));
    if (source.length) { await checkout(task.commit, path.join(scratch, "new"), source); await must("cp", ["-R", path.join(scratch, "new") + "/.", fix]); }
    for (const [i, f] of changed.entries()) if (i % 2 && changed[i - 1] === "D") await rm(path.join(fix, f), { force: true });
    const without = await grade(task, ready, base, config, tools);
    if (without.testsPass) return await reject({ bad: "its tests already pass without the change" });
    for (let i = 0; i < 2; i++) {
      const g = await grade(task, ready, fix, config, tools);
      if (!g.testsPass) return await reject({ bad: i ? "its tests pass only sometimes" : "its tests fail even with the real change, inside the sandbox", output: g.output.slice(-1500) });
    }
    await writeFile(marker, JSON.stringify(ready));
    return ready;
  } catch (e) {
    return await reject({ bad: e.message.replaceAll(/\s+/g, " ").slice(0, 400) });
  } finally { await remove(scratch); }
}

/** A fresh copy with one commit: no history, no remote, nothing from the real change. */
export async function createWorkspace(task, rules) {
  const parent = await tempDir("work"), dir = path.join(parent, "repo");
  try {
    await clone(path.join(folderOf(task), "base"), dir);
    if (rules) {
      await writeFile(path.join(dir, rules.name), rules.text);
      await git(dir, ["add", "-f", rules.name]);
      await git(dir, ["commit", "-q", "--amend", "--allow-empty", "-m", "Initial commit"]);
    }
    return dir;
  } catch (e) { await dropWorkspace(dir); throw e; }
}
export const dropWorkspace = (dir) => remove(path.dirname(dir));

export function promptFor(task, config) {
  const example = testCommand(task.test ?? config.test, ["path/to/file"]);
  return `Make this change in the repository.\n\n${task.prompt.trim()}\n\n---\nDependencies are installed and there is no network. Tests run with \`${example}\`.\n`;
}

/** One test command at a time: two of them could want the same port. */
let turn = Promise.resolve();
const alone = (work) => { const mine = turn.then(work); turn = mine.catch(() => {}); return mine; };
async function runTests(command, repo, scratch, tools) {
  for (let i = 0; ; i++) {
    const r = await alone(() => sandboxed(command, { cwd: repo, dir: scratch, tools, timeoutMs: 600_000 }));
    // An agent that tests its own work can hold the port for a moment. That says nothing about this solution.
    if (r.code === 0 || i === 3 || !/EADDRINUSE|address already in use/i.test(r.stdout + r.stderr)) return r;
    await new Promise((f) => setTimeout(f, 5000));
  }
}

/** Do these tests pass before the commit? Then an agent must be able to run them too. */
export async function passesBefore(task, files, config, tools) {
  const scratch = await tempDir("grade"), repo = path.join(scratch, "repo");
  try {
    await clone(path.join(folderOf(task), "base"), repo);
    await Promise.all(["home", "tmp"].map((d) => mkdir(path.join(scratch, d))));
    return (await runTests(testCommand(task.test ?? config.test, files), repo, scratch, tools)).code === 0;
  } finally { await killLeftovers(scratch); await remove(scratch); }
}

/** Runs the commit's tests on a clean copy that receives only what the agent changed. `rulesName` is not a change. */
export async function grade(task, ready, workspace, config, tools, rulesName) {
  const scratch = await tempDir("grade"), base = path.join(folderOf(task), "base"), repo = path.join(scratch, "repo"), gitDir = path.join(scratch, "git");
  try {
    await clone(base, repo);
    await clone(path.join(base, ".git"), gitDir); // never the workspace's own, which the agent could have changed
    await Promise.all(["home", "tmp"].map((d) => mkdir(path.join(scratch, d))));
    // A repository inside the workspace would hide its files from git, or stop it.
    const nested = await exec("find", [workspace, "-mindepth", "2", "-name", "node_modules", "-prune", "-o", "-name", ".git", "-prune", "-print0"]);
    for (const d of nested.stdout.split("\0").filter(Boolean)) await remove(d);
    const at = (...a) => git(workspace, [`--git-dir=${gitDir}`, `--work-tree=${workspace}`, ...a]);
    const add = () => at("add", "-A", "--", ".", ...(rulesName ? [`:(exclude)${rulesName}`] : []));
    await add().catch(async () => { await exec("chmod", ["-R", "u+rwX", workspace]); await add(); }); // a file that the agent left unreadable
    const test = task.test ?? config.test, words = new Set(test.split(/[\s'"=;&|()]+/).map((w) => w.replace(/^\.\//, "")));
    const changes = (await at("diff", "--cached", "--numstat", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", "HEAD")).split("\0").filter(Boolean)
      .map((l) => { const [added, removed, ...f] = l.split("\t"); return { file: f.join("\t"), added: Number(added) || 0, removed: Number(removed) || 0 }; });
    for (const { file } of changes) {
      // The commit's own tests are the grader, so nothing that the agent did to tests, or to how they run, counts.
      if (PINNED.test(file) || kindOf(file) === "test" || words.has(file)) continue;
      const from = path.join(workspace, file), to = path.join(repo, file), stat = await lstat(from).catch(() => null);
      await rm(to, { recursive: true, force: true });
      if (!stat?.isFile()) continue; // deleted, or a link that could point anywhere
      await mkdir(path.dirname(to), { recursive: true });
      await cp(from, to);
    }
    await must("cp", ["-R", path.join(folderOf(task), "tests") + "/.", repo]);
    const r = await runTests(testCommand(test, ready.files), repo, scratch, tools);
    const sum = (kind, k) => changes.filter((c) => kindOf(c.file) === kind).reduce((s, c) => s + c[k], 0);
    return { testsPass: r.code === 0, lines: sum("source", "added"), testLines: sum("test", "added"), changed: changes.map((c) => c.file), output: (r.stdout + r.stderr).slice(-4000) };
  } finally { await killLeftovers(scratch); await remove(scratch); }
}
