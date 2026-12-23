// The two secondary results that need the code of each run. Both are free.
// node study/round-2/secondary.mjs [folder]           Prints them from runs.jsonl, the patches and tests.json.
// node study/round-2/secondary.mjs [folder] --check   Applies every patch again, grades it again and tries the tests it added. Needs prepare.mjs. Writes tests.json.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { cacheOf, createWorkspace, dropWorkspace, exists, git, kindOf, loadTasks, must, sandboxed } from "../lib.mjs";
import { patchName } from "../patch.mjs";
import { cell } from "../stats.mjs";
import { codeOf, filesOf } from "./code-lines.mjs";
import { completeRepeats, exact, logRatio } from "./stats.mjs";

const HERE = import.meta.dirname, args = process.argv.slice(2), dir = path.resolve(args.find((a) => !a.startsWith("--")) ?? path.join(HERE, "data"));
const config = JSON.parse(await readFile(path.join(HERE, "config.json"), "utf8")), tasks = await loadTasks(), ids = tasks.map((t) => t.id);
const ARMS = ["naked", ...config.designs[config.design].rules], NAME = { naked: "no rules", ponytail: "ponytail", sentence: "one sentence" };
const all = (await readFile(path.join(dir, "runs.jsonl"), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
const repeats = completeRepeats(all, ids, ARMS), runs = all.filter((r) => !r.infraError && repeats.includes(r.repeat));
const patchFile = (r) => path.join(dir, "code", patchName(r.key)), testsFile = path.join(dir, "tests.json");

const binOf = async (at, repo, bin) => { const [near, root] = [at, repo].map((d) => path.join(d, "node_modules/.bin", bin)); return (await exists(near)) ? near : root; };

/** Runs one test file the way its project does, from the package that owns it. */
async function runTests(task, repo, scratch, file) {
  let at = path.dirname(path.join(repo, file));
  while (at !== repo && !(await exists(path.join(at, "package.json")))) at = path.dirname(at);
  const [bin, ...rest] = task.testCommands[0].run, options = rest.filter((a) => !/\.(test|spec)\./.test(a));
  return sandboxed([await binOf(at, repo, bin), ...options, path.relative(at, path.join(repo, file))], { cwd: at, dir: scratch, timeoutMs: 600_000 });
}

const PINNED = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lock|(vitest|vite|jest)[\w.-]*\.config\.[cm]?[jt]s|vitest\.workspace\.[cm]?[jt]s|\.npmrc)$/; // the same list as the grader

/** Puts files back as they were in the original code. */
async function undo(repo, files) {
  for (const f of files) {
    if (f.created) await rm(path.join(repo, f.file), { force: true });
    else await git(["checkout", "HEAD", "--", f.file], { cwd: repo });
  }
}

/** Grades one run again, and tries the test files it added on its own code and on the original code. */
async function check(run, task, repo, scratch) {
  const patch = await readFile(patchFile(run), "utf8"), files = filesOf(patch);
  const apply = async () => { await git(["reset", "-q", "--hard"], { cwd: repo }); await git(["clean", "-fdq"], { cwd: repo }); if (patch) await git(["apply", "--binary", "--whitespace=nowarn", patchFile(run)], { cwd: repo }); };
  const added = files.filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f.file) && !f.deleted && f.added.length).map((f) => f.file);
  const tryAll = async () => { const out = {}; for (const f of added) out[f] = (await runTests(task, repo, scratch, f)).code === 0; return out; };
  await apply();
  const after = await tryAll();
  await undo(repo, files.filter((f) => kindOf(f.file) !== "test"));
  const before = await tryAll();
  await apply();
  await undo(repo, files.filter((f) => PINNED.test(f.file)));
  await must("cp", ["-R", path.join(cacheOf(task), "tests") + "/.", repo]);
  let testsPass = true, output = "";
  for (const { cwd, run: [bin, ...rest] } of task.testCommands) {
    const r = await sandboxed([await binOf(path.join(repo, cwd), repo, bin), ...rest], { cwd: path.join(repo, cwd), dir: scratch, timeoutMs: 600_000 });
    if (r.code !== 0) { testsPass = false; output += r.stdout + r.stderr; }
  }
  const failed = [...new Set([...output.matchAll(/^ *(?:FAIL|●) +(?:\S+ > )?(.*[a-z].*?)$/gm)].map((m) => m[1].trim()).filter((n) => !/^\S+\.[jt]sx?$/.test(n)))];
  return { result: { key: run.key, testsPass, failed, files: added.map((f) => ({ file: f, before: before[f], after: after[f] })) }, output };
}

if (args.includes("--check")) {
  const only = args.find((a) => a.startsWith("--only="))?.slice(7) ?? "", workers = Number(args.find((a) => a.startsWith("--workers="))?.slice(10) ?? 4);
  const old = await exists(testsFile) ? JSON.parse(await readFile(testsFile, "utf8")) : [], out = new Map(old.map((c) => [c.key, c]));
  // One workspace serves all the runs of a task in one arm, because copying it takes longer than most of the tests.
  const queue = tasks.flatMap((task) => ARMS.map((a) => ({ task, list: runs.filter((r) => r.task === task.id && r.arm === a && r.key.includes(only)) }))).filter((q) => q.list.length);
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let q; (q = queue.shift()); ) {
      const repo = await createWorkspace(q.task), scratch = path.dirname(repo);
      try {
        for (const d of ["home", "tmp"]) await mkdir(path.join(scratch, d));
        for (const run of q.list) {
          const { result: c, output } = await check(run, q.task, repo, scratch);
          out.set(c.key, c);
          console.log(`${run.key}  ${c.files.map((f) => `${f.before ? "pass" : "fail"} to ${f.after ? "pass" : "fail"}`).join(", ") || "no tests"}  graded again: ${c.testsPass ? "pass" : "fail"}${c.testsPass === run.testsPass ? "" : ", DIFFERENT"}`);
          if (output) console.log(output.slice(-1200).replace(/^/gm, "    | "));
        }
      } finally { await dropWorkspace(repo); }
    }
  }));
  await writeFile(testsFile, "[\n" + [...out.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map((c) => JSON.stringify(c)).join(",\n") + "\n]\n");
  if (only) process.exit();
}

const own = new Map(await Promise.all(runs.map(async (r) => [r.key, codeOf(await readFile(patchFile(r), "utf8"))])));
const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length, pct = (x) => (100 * (Math.exp(x) - 1)).toFixed(1) + "%", PAIRS = [["sentence", "ponytail"], ["naked", "ponytail"], ["naked", "sentence"]];
function report(title, size) {
  const list = runs.map((r) => ({ ...r, lines: { source: { added: size(own.get(r.key)) } } }));
  const rows = ids.map((id) => ({ id, ...Object.fromEntries(ARMS.map((a) => [a, cell(list.filter((r) => r.task === id && r.arm === a))])) })).filter((t) => ARMS.every((a) => t[a].lines !== null));
  console.log(`${title}, average of all runs: ${ARMS.map((a) => `${NAME[a]} ${avg(list.filter((r) => r.arm === a), (r) => r.lines.source.added).toFixed(1)}`).join(", ")}`);
  for (const [a, b] of PAIRS) { const x = logRatio(rows, a, b, config.seed, config.level); console.log(`  ${NAME[b]}, compared with ${NAME[a]}: ${pct(x.estimate)} [${pct(x.low)}, ${pct(x.high)}], 97.5% interval`); }
}
report("Source lines without comments and blank lines", (code) => code.length);
report("Characters in those lines", (code) => code.reduce((s, l) => s + l.length, 0));

const checks = new Map(JSON.parse(await readFile(testsFile, "utf8")).map((c) => [c.key, c])), catches = (r) => checks.get(r.key).files.some((f) => !f.before && f.after);
const changed = runs.filter((r) => checks.get(r.key).testsPass !== r.testsPass);
console.log(`\nGraded again from the saved code: ${runs.length - changed.length} of ${runs.length} runs give the same answer${changed.map((r) => `\n  ${r.key}: ${r.testsPass ? "pass" : "fail"}, then ${r.testsPass ? "fail" : "pass"}`).join("")}`);
console.log("Runs that added a test that catches the bug");
for (const a of ARMS) { const l = runs.filter((r) => r.arm === a); console.log(`  ${NAME[a].padEnd(13)} ${l.filter(catches).length} of ${l.length}, and ${l.filter((r) => checks.get(r.key).files.length).length} added any test`); }
for (const [a, b] of PAIRS) {
  const count = (id, k) => { const l = runs.filter((r) => r.task === id && r.arm === k); return [l.filter(catches).length, l.length]; };
  console.log(`  ${NAME[b]}, compared with ${NAME[a]}: exact p = ${exact(ids.map((id) => [...count(id, a), ...count(id, b)])).p.toFixed(3)}`);
}
