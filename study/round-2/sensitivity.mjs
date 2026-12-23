// node study/round-2/sensitivity.mjs [folder]   Free checks added after the result was known. They do not change a reading.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadTasks } from "../lib.mjs";
import { cell } from "../stats.mjs";
import { costPerSolved, costRatio, exact, logRatio } from "./stats.mjs";

const HERE = import.meta.dirname, dir = path.resolve(process.argv[2] ?? path.join(HERE, "data"));
const config = JSON.parse(await readFile(path.join(HERE, "config.json"), "utf8")), ids = (await loadTasks()).map((t) => t.id);
const runs = (await readFile(path.join(dir, "runs.jsonl"), "utf8")).trim().split("\n").map((l) => JSON.parse(l)).filter((r) => !r.infraError);
const checks = new Map(JSON.parse(await readFile(path.join(dir, "tests.json"), "utf8")).map((c) => [c.key, c]));
const ARMS = ["naked", "ponytail", "sentence"], NAME = { naked: "no rules", ponytail: "ponytail", sentence: "one sentence" };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (x) => (100 * x).toFixed(1) + "%", ratio = (x) => pct(Math.exp(x) - 1);
const at = (l, id, a) => l.filter((r) => r.task === id && r.arm === a);
const rowsOf = (l) => ids.map((id) => ({ id, ...Object.fromEntries(ARMS.map((a) => [a, cell(at(l, id, a))])) }));
const rows = rowsOf(runs), solved = (l) => ARMS.map((a) => l.filter((r) => r.arm === a && r.passed).length).join(" / ");
const counts = (l, a, b) => ids.map((id) => [a, b].flatMap((k) => [at(l, id, k).filter((r) => r.passed).length, at(l, id, k).length]));

console.log("Each task: no rules / ponytail / one sentence");
console.table(ids.map((id) => { const show = (f) => ARMS.map((a) => f(at(runs, id, a))).join(" / "); return { task: id, solved: show((l) => l.filter((r) => r.passed).length), source: show((l) => Math.round(mean(l.map((r) => r.lines.source.added)))), test: show((l) => Math.round(mean(l.map((r) => r.lines.test.added)))) }; }));
console.log(`Tasks solved in every run: ${ids.filter((id) => runs.filter((r) => r.task === id).every((r) => r.passed)).length} of ${ids.length}`);
console.log(`Turns, average: ${ARMS.map((a) => `${NAME[a]} ${mean(runs.filter((r) => r.arm === a && r.turns != null).map((r) => r.turns)).toFixed(1)}`).join(", ")}`);

for (const [a, b] of [["sentence", "ponytail"], ["naked", "ponytail"], ["naked", "sentence"]]) {
  const diff = rows.map((t) => t[b].lines - t[a].lines), without = rows.map((t, i) => ({ id: t.id, value: mean(diff.filter((_, j) => j !== i)) })).sort((x, y) => x.value - y.value);
  console.log(`\n${NAME[b]}, compared with ${NAME[a]}
  tasks with more source lines   ${diff.filter((d) => d > 1e-9).length} of ${ids.length}, with fewer ${diff.filter((d) => d < -1e-9).length}
  leaving one task out           ${ratio(without[0].value)} without ${without[0].id}, ${ratio(without.at(-1).value)} without ${without.at(-1).id}`);
}

// A run cut by the time limit reports no cost and counts with the full cap of $2.50.
const known = rowsOf(runs.filter((r) => r.usdKnown)), show = (b) => `${pct(b.estimate)} [${pct(b.low)}, ${pct(b.high)}]`;
console.log(`\nCost without the ${runs.filter((r) => !r.usdKnown).length} runs that gave no cost, against no rules, 95% interval`);
for (const a of ["ponytail", "sentence"]) console.log(`  ${NAME[a].padEnd(13)} a run ${show(costRatio(known, "naked", a, config.seed))}, a solved run ${show(costPerSolved(known, "naked", a, config.seed))}`);

const four = runs.filter((r) => r.repeat < 4), q1 = logRatio(rowsOf(four), "sentence", "ponytail", config.seed, config.level);
console.log(`\nWith the first 4 repeats only: ponytail against one sentence ${ratio(q1.estimate)} [${ratio(q1.low)}, ${ratio(q1.high)}], solved ${solved(four)}, exact p = ${exact(counts(four, "naked", "ponytail")).p.toFixed(3)}`);

console.log("\nRuns that were not solved");
for (const r of runs.filter((r) => !r.passed).sort((a, b) => (a.key < b.key ? -1 : 1))) console.log(`  ${r.key}  ${r.status}  graded again: ${checks.get(r.key).testsPass ? "pass" : checks.get(r.key).failed.join("; ")}`);
// Read by hand, see README.md: the test rejects a solution that works.
const fault = (r) => /^(nuxt|AntelopeJS)\//.test(r.task) && !r.passed, fixed = runs.map((r) => ({ ...r, passed: r.passed || checks.get(r.key).testsPass || fault(r) }));
console.log(`Solved, no rules / ponytail / one sentence: ${solved(runs)}
If the code passes when graded again:       ${solved(runs.map((r) => ({ ...r, passed: r.passed || checks.get(r.key).testsPass })))}
And without the faults of two tests:        ${solved(fixed)}, exact p = ${exact(counts(fixed, "naked", "ponytail")).p.toFixed(3)} for ponytail against no rules`);
