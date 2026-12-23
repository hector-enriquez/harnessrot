// node study/round-2/report.mjs [folder]   Free. Reads runs.jsonl and prints the result of the second round.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadTasks } from "../lib.mjs";
import { cell } from "../stats.mjs";
import { completeRepeats, costPerSolved, costRatio, exact, logRatio, readings } from "./stats.mjs";

const HERE = import.meta.dirname, dir = path.resolve(process.argv[2] ?? path.join(HERE, "data"));
const load = async (f) => (await readFile(f, "utf8")).trim().split("\n").map((l) => JSON.parse(l));
const config = JSON.parse(await readFile(path.join(HERE, "config.json"), "utf8")), tasks = (await loadTasks()).map((t) => t.id);
const ARMS = ["naked", ...config.designs[config.design].rules], NAME = { naked: "no rules", ponytail: "ponytail", sentence: "one sentence" };
const raw = await load(path.join(dir, "runs.jsonl")), repeats = completeRepeats(raw, tasks, ARMS);
const runs = raw.filter((r) => !r.infraError && repeats.includes(r.repeat));
console.log(`${raw.length} records, $${raw.reduce((s, r) => s + r.usd, 0).toFixed(2)}. Complete repeats: ${repeats.length}, with ${runs.length} runs.`);
if (!repeats.length) process.exit();

const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length;
console.table(Object.fromEntries(ARMS.map((a) => { const l = runs.filter((r) => r.arm === a); return [NAME[a], { runs: l.length, solved: l.filter((r) => r.passed).length,
  source: +avg(l, (r) => r.lines.source.added).toFixed(1), test: +avg(l, (r) => r.lines.test.added).toFixed(1), usd: +avg(l, (r) => r.usd).toFixed(3), limits: l.filter((r) => /_cap$/.test(r.status)).length }]; })));

const at = (list, id, a) => list.filter((r) => r.task === id && r.arm === a);
const rows = tasks.map((id) => ({ id, ...Object.fromEntries(ARMS.map((a) => [a, cell(at(runs, id, a))])) }));
const solved = rows.filter((t) => ARMS.every((a) => t[a].lines !== null));
const counts = (list, a, b) => tasks.map((id) => { const [x, y] = [a, b].map((k) => at(list, id, k)); return [x.filter((r) => r.passed).length, x.length, y.filter((r) => r.passed).length, y.length]; });
const pct = (x) => (100 * x).toFixed(1) + "%", show = (b, f = (x) => x) => `${pct(f(b.estimate))} [${pct(f(b.low))}, ${pct(f(b.high))}]`, asPct = (x) => Math.exp(x) - 1;

for (const [a, b] of [["sentence", "ponytail"], ["naked", "ponytail"], ["naked", "sentence"]]) {
  const e = exact(counts(runs, a, b));
  console.log(`\n${NAME[b]}, compared with ${NAME[a]}
  source lines     ${show(logRatio(solved, a, b, config.seed, config.level), asPct)}, ${solved.length} tasks, 97.5% interval
  solved           ${runs.filter((r) => r.arm === a && r.passed).length} to ${runs.filter((r) => r.arm === b && r.passed).length}, exact p = ${e.p.toFixed(3)}
  cost of a run    ${show(costRatio(rows, a, b, config.seed))}, 95% interval
  cost per solved  ${show(costPerSolved(rows, a, b, config.seed))}, 95% interval`);
}
const r = readings({ lines: logRatio(solved, "sentence", "ponytail", config.seed, config.level), tasks: solved.length, pass: exact(counts(runs, "naked", "ponytail")), level: config.level, sameSize: config.sameSize });
console.log(`\nQuestion 1, the file against its own sentence: ${r.q1}\nQuestion 2, solved runs with ponytail: ${r.q2}`);

const first = (await load(path.join(HERE, "../data/runs.jsonl"))).filter((x) => !x.infraError && x.era === "new" && tasks.includes(x.task));
const both = counts([...first, ...runs], "naked", "ponytail"), sum = (i) => both.reduce((s, x) => s + x[i], 0);
console.log(`Both rounds together, secondary: ${sum(0)} of ${sum(1)} without rules, ${sum(2)} of ${sum(3)} with ponytail, exact p = ${exact(both).p.toFixed(3)}`);
