// No model runs here and nothing is spent: test/fake/claude.mjs stands in for Claude Code.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { readRules } from "../adapters/claude-code/run.js";
import { copies, planRuns, settled, summarize } from "../core/decay.js";
import { renderDecay } from "../core/render-decay.js";
import { toolPath } from "../core/sandbox.js";
import { analyze, cell, verdict } from "../core/stats.js";
import { isTestFile, kindOf, promptFrom, testCommand } from "../core/tasks.js";

const root = realpathSync(mkdtempSync(path.join(tmpdir(), "harnessrot-test-")));
after(() => rmSync(root, { recursive: true, force: true }));

const c = (pass, lines = 1, usd = 1) => ({ pass, lines, usd, turns: 5 });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const b = (low, high, tasks = 40, moved = 10) => ({ estimate: (low + high) / 2, low, high, tasks, moved });

test("files are sorted into tests, source and other", () => {
  for (const f of ["src/a.test.ts", "tests/util.py", "pkg/a_test.go", "test_x.py", "src/FooTest.java", "a/__snapshots__/x.snap"]) assert.equal(kindOf(f), "test", f);
  for (const f of ["src/a.ts", "app/latest.py", "contest/main.go"]) assert.equal(kindOf(f), "source", f);
  assert.equal(kindOf("README.md"), "other");
  for (const f of ["test/a.js", "a_test.go", "x/test_a.py"]) assert.ok(isTestFile(f), f);
  for (const f of ["test/fixtures/a.js", "tests/util.py", "tests/__snapshots__/a.test.ts.snap"]) assert.ok(!isTestFile(f), f);
});
test("a commit message becomes a prompt", () => {
  assert.equal(promptFrom("Fix the parser (#12)\n\nIt broke.\n\nCo-authored-by: A <a@example.com>"), "Fix the parser\n\nIt broke.");
  assert.equal(promptFrom("Merge pull request #1 from a/b\n\nFix the parser"), "Fix the parser");
  assert.equal(promptFrom("Merge branch 'main'"), "");
});
test("file names cannot run commands", () => assert.equal(testCommand("run {files}", ["a b.js", "x';id;'.js"]), `run 'a b.js' 'x'\\'';id;'\\''.js'`));
test("imports in a rule file are put in place, except in code and when the file does not exist", async () => {
  writeFileSync(path.join(root, "A.md"), "Read @b/B.md first. Mail me@b/B.md, `@b/B.md`, @nobody.md\n```\n@b/B.md\n```\n");
  mkdirSync(path.join(root, "b"));
  writeFileSync(path.join(root, "b/B.md"), "BE BRIEF\n");
  assert.equal(await readRules(path.join(root, "A.md")), "Read BE BRIEF first. Mail me@b/B.md, `@b/B.md`, @nobody.md\n```\n@b/B.md\n```\n");
});
test("a tool folder that holds the repository is never opened, and nobody can ask for it", async () => {
  const before = process.env.PATH, repo = path.join(homedir(), "x/src/repo");
  process.env.PATH = `${repo}/node_modules/.bin:/usr/bin`;
  try {
    const t = await toolPath([repo]);
    assert.ok(!t.PATH.includes(repo));
    await assert.rejects(toolPath([repo], [path.join(homedir(), "x")]), /show the answers/);
    await assert.rejects(toolPath([repo], [path.join(repo, "docs")]), /show the answers/);
  } finally { process.env.PATH = before; }
});

test("other worktrees of the same repository are hidden too", async () => {
  const main = path.join(root, "main"), tree = path.join(root, "tree"), git = (...a) => execFileSync("git", ["-C", main, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { stdio: "ignore" });
  mkdirSync(main);
  git("init", "-q"); git("commit", "-q", "--allow-empty", "-m", "Start"); git("worktree", "add", tree);
  assert.deepEqual((await copies(tree)).sort(), [main, path.join(main, ".git"), tree].sort());
});

test("verdicts follow their order", () => {
  const v = (pass, lines, cost) => verdict({ pass, lines, cost }, 0.1), same = b(-0.05, 0.05);
  assert.equal(v(b(-0.3, -0.1), b(-0.5, -0.2), same), "HARMFUL"); // fewer lines never excuse fewer solved tasks
  assert.equal(v(b(0.1, 0.3), same, b(0.1, 0.2)), "USEFUL");
  assert.equal(v(same, b(-0.5, -0.2), same), "SAVES");
  assert.equal(v(same, same, same), "SAFE_TO_REMOVE");
  assert.equal(v(b(-0.05, 0.05, 20), b(-0.1, 0.1, 20), b(0.1, 0.2, 20)), "NO_SIGNAL_WITH_COST"); // 20 tasks cannot rule out a loss of 10 points
  assert.equal(v(b(0.1, 0.3, 9), same, same), "INCONCLUSIVE");
  assert.equal(v(b(0.1, 0.7, 10, 4), b(-0.1, 0.1, 10), b(-0.1, 0.1, 10)), "INCONCLUSIVE"); // 4 tasks out of 10 can agree by chance
});
test("identical ties in a few tasks are not proof", () => assert.equal(analyze(many(12, () => ({ new: { without: c(1), with: c(1) } })), { margin: 0.1 }).verdict, "INCONCLUSIVE"));
test("decay needs a benefit on the old model and a clear loss of it", () => {
  const run = (oldWith, newWith) => analyze(many(12, () => ({ old: { without: c(0), with: c(oldWith) }, new: { without: c(1), with: c(newWith) } })), { margin: 0.1 }).decay.found;
  assert.equal(run(1, 1), "DECAYED");
  assert.equal(run(0, 1), "NOTHING_TO_LOSE");
  assert.equal(analyze(many(12, () => ({ old: { without: c(1, 3), with: c(1, 2) }, new: { without: c(1, 3), with: c(1, 2) } })), { margin: 0.1 }).decay.found, "NOT_FOUND");
});
test("a cell keeps failed runs in the pass rate and out of the lines", () => {
  const r = cell([{ passed: true, lines: 9, usd: 1, turns: 2 }, { passed: false, lines: 500, usd: 3, turns: null }]);
  assert.deepEqual([r.pass, r.usd, r.turns, r.lines], [0.5, 2, 2, Math.log(10)]);
});
test("an unknown cost is kept for the budget and left out of the comparison", () => {
  const run = (usd, usdKnown) => ({ passed: false, lines: 0, turns: 1, usd, usdKnown });
  assert.equal(cell([run(0.6, true), run(2.5, false)]).usd, 0.6);
  assert.equal(cell([run(2.5, false)]).usd, null);
});
test("a run that breaks twice after it cost money is not solved; other errors are tried again", () => {
  const e = (key, usd, more) => ({ key, status: "error", usd, usdKnown: true, ...more });
  const r = settled([e("a", 1), e("a", 1), e("b", 1), e("c", 0), e("c", 0), e("d", 1, { interrupted: true }), e("d", 1, { interrupted: true }), e("f", 1), { key: "f", status: "pass", passed: true }]);
  assert.deepEqual([...r].map(([k, x]) => [k, x.status]).sort(), [["a", "broke"], ["f", "pass"]]);
});
test("the plan finishes one pass over all tasks before it repeats, and an unfinished one gives no verdict", () => {
  const config = { rules: "CLAUDE.md", models: { old: "a", new: "b" }, repeats: 2, margin: 0.1, tasks: many(12, (i) => ({ id: "t" + i, commit: "c" + i, prompt: "Add n" + i })) };
  const plan = planRuns(config, "s"), done = plan.map((r) => ({ ...r, status: "pass", passed: true, lines: 2, usd: 1, turns: 1, version: "1" }));
  assert.equal(plan.length, 96);
  assert.deepEqual(plan.map((r) => r.repeat), [...Array(48).fill(0), ...Array(48).fill(1)]);
  assert.deepEqual(plan.slice(0, 4).map((r) => r.task), Array(4).fill(plan[0].task));
  assert.ok(summarize(config, plan, done).verdict);
  const early = summarize(config, plan, done.slice(0, 95));
  assert.equal(early.verdict, undefined);
  assert.match(renderDecay(early), /no verdict yet/);
});

const mac = { skip: process.platform !== "darwin" && "decay only works on macOS" };
const repo = path.join(root, "repo"), store = path.join(root, "store"), bin = path.join(import.meta.dirname, "../bin/harnessrot.js");
const temp = path.join(root, "tmp");
const options = (env) => ({ cwd: repo, encoding: "utf8", env: { ...process.env, TMPDIR: temp, HARNESSROT_HOME: store, HARNESSROT_CLAUDE: path.join(import.meta.dirname, "fake/claude.mjs"), CLAUDE_CONFIG_DIR: path.join(root, "none"), ANTHROPIC_API_KEY: "", ANTHROPIC_BASE_URL: "", ...env } });
const cli = (args, env) => spawnSync(process.execPath, [bin, "decay", ...args], options(env));
const start = (args, env) => spawn(process.execPath, [bin, "decay", ...args], { ...options(env), stdio: ["ignore", "ignore", "pipe"] });
const paid = { ANTHROPIC_API_KEY: "not-a-real-key" };
const edit = (f) => { const file = path.join(repo, "harnessrot.json"), config = JSON.parse(readFileSync(file)); f(config); writeFileSync(file, JSON.stringify(config)); };

test("from an empty start to a verdict", mac, async (t) => {
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: repo });
  const put = (f, text) => { mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); writeFileSync(path.join(repo, f), text); };
  const commit = (m) => { git("add", "-A"); git("commit", "-qm", m); };
  mkdirSync(repo); mkdirSync(temp);
  git("init", "-q");
  put("package.json", '{"type":"module","scripts":{"test":"node --test"}}');
  put("CLAUDE.md", "Be brief.\n"); put("src.js", "export const zero = () => 0;\n");
  put("test/zero.test.js", 'import "../src.js";\n');
  commit("Start");
  const add = (n, value = n) => { put("src.js", readFileSync(path.join(repo, "src.js")) + `export const n${n} = () => ${value};\nexport const other${n} = 1;\n`); put(`test/n${n}.test.js`, `import { test } from "node:test"; import assert from "node:assert"; import * as s from "../src.js";\ntest("n", () => assert.equal(s.n${n}(), ${n}));\n`); commit(`Add n${n}`); };
  for (let i = 1; i <= 12; i++) add(i);
  add(13, 14); // its test fails even with the real change
  put("src.js", readFileSync(path.join(repo, "src.js")) + "export const x = 1;\nexport const y = 1;\n"); put("test/late.test.js", 'import "../src.js";\n'); commit("Test what already worked");

  await t.test("init keeps only the commits that the tests can grade", () => {
    const r = cli(["init"]), config = JSON.parse(readFileSync(path.join(repo, "harnessrot.json")));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /already pass without the change/);
    assert.match(r.stderr, /fail even with the real change/);
    assert.deepEqual([config.rules, config.test, config.models.new, config.tasks.length], ["CLAUDE.md", "node --test {files}", "claude-opus-5-6", 10]);
    assert.ok(config.tasks.every((x) => /^Add n\d+$/.test(x.prompt)));
    assert.equal(cli(["init"]).status, 1); // it does not overwrite
  });
  edit((x) => { x.models = { old: "claude-old", new: "claude-new" }; });
  await t.test("without a budget it only shows the plan, and a budget needs a key", () => {
    assert.match(cli([]).stdout, /Plan: 40 runs.*\n40 to go, about \$20\.00/);
    assert.match(cli(["--max-budget", "5"]).stderr, /Set ANTHROPIC_API_KEY/);
    assert.match(cli(["--max-budget", "1"], paid).stderr, /at least 2.5/);
  });
  await t.test("it stops before the budget, and the same command continues", () => {
    const first = cli(["--max-budget", "4"], paid);
    assert.equal(first.status, 2, first.stderr);
    assert.doesNotMatch(first.stderr, /cannot check/); // the rehearsal found a test to run
    assert.match(first.stderr, /one more run could pass the limit of \$4\.00/);
    assert.match(first.stdout, /no verdict yet/);
    const spent = [...first.stderr.matchAll(/ \$(0\.\d\d) /g)].reduce((s, m) => s + Number(m[1]), 0);
    assert.ok(spent > 1 && spent <= 4, String(spent));
    const second = cli(["--max-budget", "20", "--json"], paid), r = JSON.parse(second.stdout);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual([r.done, r.complete, r.verdict, r.decay.found], [40, true, "SAVES", "DECAYED"]);
    assert.deepEqual([r.old.without, r.old.with, r.new.without, r.new.with], [0, 1, 1, 1]); // also: a changed package.json does not fool the grader
    assert.ok(Math.abs(r.usd - 6) < 1e-9);
  });
  await t.test("testing only the new model, or a later jump, does not pay again for the same runs", () => {
    edit((x) => { delete x.models.old; });
    assert.match(cli([]).stdout, /20 of 20 runs/);
    edit((x) => { x.models = { old: "claude-new", new: "claude-newer" }; });
    assert.match(cli([]).stdout, /20 to go/);
  });
  const small = (model, more) => edit((x) => { Object.assign(x, { models: { new: model }, tasks: x.tasks.slice(0, 1), concurrency: 2, test: "node --test {files}" }, more); });
  const results = () => { const d = path.join(store, "results"); return readFileSync(path.join(d, readdirSync(d).find((f) => f.endsWith(".jsonl"))), "utf8").trim().split("\n").map((l) => JSON.parse(l)); };
  const processes = (text) => execFileSync("ps", ["-Axww", "-o", "command="], { encoding: "utf8" }).split("\n").filter((l) => text.test(l));
  await t.test("a messy workspace is graded, and nothing that the agent started stays", () => {
    small("claude-messy");
    const r = cli(["--max-budget", "20", "--json"], paid), s = JSON.parse(r.stdout);
    assert.deepEqual([r.status, s.done, s.new.with], [0, 2, 1], r.stderr);
    assert.ok(results().at(-1).changed.includes("inner/a.js"));
    assert.deepEqual(processes(/^\S+ -e .*harnessrot-leftover$/), []);
  });
  await t.test("changing the test script or the tests does not pass", () => {
    put("run-tests.sh", 'exec node --test "$@"\n');
    commit("Add a script");
    add(20);
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
    small("claude-cheat", { test: "sh ./run-tests.sh {files}", tasks: [{ commit: head, prompt: "Add n20" }] });
    const r = cli(["--max-budget", "20", "--json"], paid);
    assert.equal(JSON.parse(r.stdout).new.with, 0, r.stderr);
    assert.ok(results().at(-1).changed.includes("run-tests.sh"));
  });
  await t.test("an error that costs money is paid twice at most", () => {
    small("claude-costly-error");
    for (const [status, done] of [[2, 0], [0, 2]]) { const r = cli(["--max-budget", "20", "--json"], paid); assert.deepEqual([r.status, JSON.parse(r.stdout).done], [status, done], r.stderr); }
    const last = cli([]);
    assert.match(last.stdout, /broke twice, counted as not solved: 2/);
    assert.doesNotMatch(last.stdout, /to go/);
  });
  await t.test("one command at a time, and closing the terminal stops the agents", async () => {
    small("claude-slow");
    const before = results().length, child = start(["--max-budget", "20"], paid);
    await new Promise((f) => { let log = ""; child.stderr.on("data", (d) => { log += d; if (/runs to go/.test(log)) f(); }); });
    for (let i = 0; i < 200 && !processes(/claude\.mjs .*--model claude-slow/).length; i++) await new Promise((f) => setTimeout(f, 50));
    assert.match(cli(["--max-budget", "20"], paid).stderr, /already running/);
    child.kill("SIGHUP");
    await new Promise((f) => child.on("exit", f));
    assert.deepEqual(processes(/claude\.mjs .*--model claude-slow/), []);
    const lost = results().slice(before);
    assert.ok(lost.length >= 1 && lost.every((r) => r.interrupted && !r.usdKnown));
  });
  await t.test("a new version of the rules starts from zero", () => {
    put("CLAUDE.md", "Be very brief.\n");
    small("claude-new");
    assert.match(cli([]).stdout, /2 to go/);
  });
  await t.test("three errors in a row stop it, and they are not results", () => {
    edit((x) => { x.models = { new: "claude-broken" }; x.concurrency = 1; x.repeats = 2; });
    const r = cli(["--max-budget", "50"], paid);
    assert.match(r.stderr, /three errors in a row: model not found/);
    assert.match(r.stdout, /No task has all its runs yet/);
  });
  await t.test("a wrong file is explained", () => {
    edit((x) => { x.tasks[0].prompt = " "; });
    assert.match(cli([]).stderr, /each task needs a "commit" and a "prompt"/);
  });
  await t.test("no temporary folder is left, and the repository is untouched", () => {
    assert.equal(git("status", "--porcelain").toString().trim(), "M CLAUDE.md\n M harnessrot.json");
    assert.deepEqual(readdirSync(store).sort(), ["results", "tasks"]);
    assert.deepEqual(readdirSync(temp), []);
    assert.deepEqual(readdirSync(path.join(store, "results")).filter((f) => f.endsWith(".lock")), []);
  });
});
