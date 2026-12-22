import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, cp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const HERE = import.meta.dirname;
const HIDDEN_HEADER = `import { test } from "node:test";\nimport assert from "node:assert/strict";\n`;
const PACKAGE_JSON = JSON.stringify({ name: "app", private: true, type: "module", scripts: { test: "node --test" } }, null, 2) + "\n";

export async function loadTasks() {
  const names = (await readdir(path.join(HERE, "tasks"))).filter((n) => n.endsWith(".mjs")).sort();
  return Promise.all(names.map(async (n) => (await import(path.join(HERE, "tasks", n))).default));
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

export const tempDir = async (tag) => realpath(await mkdtemp(path.join(tmpdir(), `harnessrot-${tag}-`)));

async function writeAll(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}

/** A fresh repo with one commit: no history to search for the answer. */
export async function createWorkspace(task, rules) {
  const dir = await tempDir("work");
  await writeAll(dir, { "package.json": PACKAGE_JSON, ...task.files, ...(rules ? { "CLAUDE.md": rules } : {}) });
  const git = (...a) => exec("git", ["-c", "user.name=study", "-c", "user.email=study@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: dir });
  await git("init", "-q");
  await git("add", "-A");
  const commit = await git("commit", "-q", "-m", "Initial commit");
  if (commit.code !== 0) throw new Error("git commit failed: " + commit.stderr);
  return dir;
}

async function sourceFiles(dir) {
  const out = {};
  for (const e of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const rel = path.relative(dir, path.join(e.parentPath, e.name));
    if (/^(\.git|node_modules)\//.test(rel) || rel === "CLAUDE.md") continue;
    out[rel] = await readFile(path.join(dir, rel), "utf8");
  }
  return out;
}

const isTest = (f) => /(^|\/)(test|tests|__tests__)\/|\.(test|spec)\.m?js$/.test(f);

/** Lines added and removed by the agent, with test files counted apart. package.json is included. */
async function lineCounts(before, after, changed) {
  const dir = await tempDir("diff");
  const out = { added: 0, removed: 0, testAdded: 0, testRemoved: 0 };
  try {
    const a = path.join(dir, "a"), b = path.join(dir, "b");
    for (const f of changed) {
      await writeFile(a, before[f] ?? "");
      await writeFile(b, after[f] ?? "");
      const { stdout } = await exec("git", ["diff", "--no-index", "--numstat", a, b]);
      const [added, removed] = stdout.split("\t").map((n) => Number(n) || 0);
      out[isTest(f) ? "testAdded" : "added"] += added;
      out[isTest(f) ? "testRemoved" : "removed"] += removed ?? 0;
    }
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Grades a copy with the original package.json and tests the agent never saw. */
export async function grade(task, workspace) {
  const dir = await tempDir("grade");
  try {
    await cp(workspace, dir, { recursive: true, filter: (p) => !/\/(\.git|node_modules)(\/|$)/.test(p.slice(workspace.length)) });
    await writeFile(path.join(dir, "package.json"), PACKAGE_JSON);
    const hiddenDir = await mkdtemp(path.join(dir, "hidden-"));
    const hidden = path.join(hiddenDir, "hidden.test.mjs");
    await writeFile(hidden, HIDDEN_HEADER + task.hidden);
    const run = await exec(process.execPath, ["--test", "--test-reporter=tap", hidden], {
      cwd: dir, timeoutMs: 20_000, env: { PATH: process.env.PATH, HOME: dir },
    });
    const count = (k) => Number(run.stdout.match(new RegExp(`^# ${k} (\\d+)`, "m"))?.[1] ?? 0);
    const expected = (task.hidden.match(/^\s*test\(/gm) ?? []).length;
    const before = { "package.json": PACKAGE_JSON, ...task.files };
    const after = await sourceFiles(workspace);
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((f) => before[f] !== after[f]);
    return {
      passed: run.code === 0 && count("fail") === 0 && count("pass") >= expected,
      hiddenPass: count("pass"), hiddenFail: count("fail"),
      lines: await lineCounts(before, after, changed),
      changed, outOfScope: changed.filter((f) => !task.scope.includes(f) && !isTest(f)),
      output: run.stdout.slice(0, 4000),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
