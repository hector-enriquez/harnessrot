// Downloads and installs every task once into study/.cache. Free; needs network. node study/prepare.mjs [filter]
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CACHE, CLAUDE, cacheOf, exec, must, clone, exists, git, loadTasks, sandboxed, sha, stripAgentFiles, tempDir } from "./lib.mjs";

const filter = process.argv[2] ?? "";
const queue = (await loadTasks({ reserve: true })).filter((t) => t.id.includes(filter));
await mkdir(CACHE, { recursive: true });
const { claudeCode } = JSON.parse(await readFile(path.join(import.meta.dirname, "config.json"), "utf8"));
if (!(await exec(CLAUDE, ["--version"])).stdout.startsWith(claudeCode + " ")) {
  await must("npm", ["install", "--prefix", path.join(CACHE, "cli"), "--no-audit", "--no-fund", `@anthropic-ai/claude-code@${claudeCode}`], { timeoutMs: 300_000 });
}

/** Dependencies are third-party code: install scripts stay off, and nothing can read the home folder. */
async function install(repo, dir) {
  const pkg = JSON.parse(await readFile(path.join(repo, "package.json"), "utf8"));
  const pin = /^(pnpm|yarn|bun|npm)@([0-9][\w.-]*)/.exec(pkg.packageManager ?? "")?.[2];
  const has = (f) => exists(path.join(repo, f));
  const bin = path.join(dir, "pm/node_modules/.bin/");
  const env = {
    npm_config_cache: dir + "/cache", npm_config_store_dir: dir + "/store", pnpm_config_store_dir: dir + "/store", XDG_DATA_HOME: dir + "/home/data",
    XDG_CACHE_HOME: dir + "/home/cache", XDG_STATE_HOME: dir + "/home/state", npm_config_ignore_scripts: "true", npm_config_audit: "false", npm_config_fund: "false",
    YARN_ENABLE_SCRIPTS: "false", YARN_IGNORE_PATH: "1", YARN_ENABLE_TELEMETRY: "0", YARN_CACHE_FOLDER: dir + "/cache", YARN_GLOBAL_FOLDER: dir + "/store", BUN_INSTALL_CACHE_DIR: dir + "/cache",
  };
  const run = async (args, cwd) => {
    const r = await sandboxed(args, { cwd, dir, net: true, env, timeoutMs: 300_000 });
    if (r.code !== 0) throw new Error(`${args.slice(0, 3).join(" ")} failed: ${(r.stdout + r.stderr).slice(-500)}`);
  };
  const tool = (pkgs) => run(["npm", "install", "--prefix", dir + "/pm", "--ignore-scripts", ...pkgs], dir);
  if (await has("pnpm-lock.yaml")) {
    await tool([`pnpm@${pin ?? "latest"}`]);
    await run([bin + "pnpm", "install", "--frozen-lockfile", "--ignore-scripts", "--store-dir", dir + "/store"], repo);
  } else if (await has("package-lock.json")) await run(["npm", "ci", "--ignore-scripts"], repo);
  else if (await has("yarn.lock")) {
    const berry = pin && !pin.startsWith("1.");
    await tool([berry ? `@yarnpkg/cli-dist@${pin}` : "yarn@1.22.22"]);
    await run([bin + "yarn", "install", ...(berry ? ["--immutable"] : ["--frozen-lockfile", "--ignore-scripts"])], repo);
  } else if (await has("bun.lock")) {
    await tool([`bun@${pin ?? "latest"}`]);
    const native = path.join(dir, "pm/node_modules/@oven", `bun-${process.platform}-${process.arch === "arm64" ? "aarch64" : "x64"}`, "bin/bun");
    await run([native, "install", "--frozen-lockfile", "--ignore-scripts"], repo);
  } else throw new Error("no lockfile");
}

async function prepare(task) {
  const out = cacheOf(task);
  if (await exists(path.join(out, "ready.json"))) return "cached";
  await rm(out, { recursive: true, force: true });
  const [repoName] = task.id.split("#"), dir = await tempDir("prep"), full = dir + "/full", base = dir + "/base";
  try {
    await Promise.all(["home", "tmp", "full"].map((d) => mkdir(path.join(dir, d))));
    const headers = { "user-agent": "harnessrot-study", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
    const res = await fetch(task.issue.replace("https://github.com/", "https://api.github.com/repos/"), { headers });
    if (!res.ok) throw new Error("could not download the issue: " + res.status);
    const { title, body } = await res.json();
    if (sha(title + "\n" + body) !== task.issueSha256) throw new Error("the issue text no longer matches its sha256");
    // The history stays in `full`, which is deleted. Only plain files move on.
    await git(["init", "-q"], { cwd: full });
    await git(["fetch", "-q", "--depth", "2", `https://github.com/${repoName}`, task.fix], { cwd: full });
    const pick = async (commit, files, to) => {
      await mkdir(to);
      await git(["read-tree", commit], { cwd: full });
      await git(["checkout-index", "-f", ...(files ? ["--", ...files] : ["-a"])].toSpliced(2, 0, `--prefix=${to}/`), { cwd: full });
    };
    await pick(task.base, null, base);
    await pick(task.fix, task.source, dir + "/fix");
    await pick(task.fix, task.tests, dir + "/tests");
    const removed = await stripAgentFiles(base);
    await git(["init", "-q"], { cwd: base });
    await writeFile(path.join(base, ".git/info/exclude"), "node_modules\n");
    await git(["add", "-A", "-f", "."], { cwd: base });
    await git(["commit", "-q", "-m", "Initial commit"], { cwd: base });
    await rename(path.join(base, ".git"), dir + "/git");
    await install(base, dir);
    const dirty = await git([`--git-dir=${dir}/git`, `--work-tree=${base}`, "status", "--porcelain"], { cwd: base });
    await mkdir(out);
    for (const d of ["base", "git", "fix", "tests"]) await clone(path.join(dir, d), path.join(out, d));
    await writeFile(path.join(out, "issue.json"), JSON.stringify({ title, body }));
    await writeFile(path.join(out, "ready.json"), JSON.stringify({ node: process.version, removed, dirtyAfterInstall: dirty.split("\n").filter(Boolean) }, null, 2));
    return `removed ${removed.length ? removed.join(", ") : "nothing"}${dirty ? "; changed by install: " + dirty.trim() : ""}`;
  } finally { await rm(dir, { recursive: true, force: true }); }
}

let failed = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let t; (t = queue.shift()); ) {
    try { console.log("ok  ", t.id, " ", await prepare(t)); } catch (e) { failed++; console.log("BAD ", t.id, " ", e.message); }
  }
}));
process.exitCode = failed ? 1 : 0;
