// node study/round-2/simulate.mjs   Free. What this round can detect, simulated from the runs of the first one.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadTasks } from "../lib.mjs";
import { cell } from "../stats.mjs";
import { exact } from "./stats.mjs";

const HERE = import.meta.dirname, N = 2000, tasks = (await loadTasks()).map((t) => t.id);
const runs = (await readFile(path.join(HERE, "../data/runs.jsonl"), "utf8")).trim().split("\n").map((l) => JSON.parse(l)).filter((r) => !r.infraError && r.era === "new");
const at = (id, arm) => runs.filter((r) => r.task === id && r.arm === arm), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
let s = 7;
const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const variance = (x) => { const m = mean(x); return x.reduce((q, y) => q + (y - m) ** 2, 0) / (x.length - 1); };

// Question 2. The pass rate of each task, pulled a little toward 93% because it comes from 3 runs.
const rate = (id, arm) => (at(id, arm).filter((r) => r.passed).length + 0.5 * 0.93) / 3.5;
for (const [name, share] of [["the drop of the first round", 1], ["half of it", 0.5], ["no drop", 0]]) for (const n of [4, 5]) {
  let found = 0;
  for (let i = 0; i < N; i++) {
    const rows = tasks.map((id) => { const a = rate(id, "naked"), b = a + share * (rate(id, "ponytail") - a); let x = 0, y = 0; for (let j = 0; j < n; j++) { x += random() < a; y += random() < b; } return [x, n, y, n]; });
    const e = exact(rows); found += e.p < 0.025 && !e.more;
  }
  console.log(`Question 2, ${n} repeats, ${name}: FEWER_SOLVED ${Math.round((100 * found) / N)}% of the time`);
}
// Question 1. The effect of each task in the first round, plus the noise between runs. 2.53 is the 97.5% limit of a t test with 13 degrees of freedom.
const log = (r) => Math.log(r.lines.source.added + 1), used = tasks.filter((id) => ["naked", "ponytail"].every((a) => at(id, a).some((r) => r.passed)));
const effect = used.map((id) => cell(at(id, "ponytail")).lines - cell(at(id, "naked")).lines);
const noise = Math.sqrt(mean(tasks.flatMap((id) => ["naked", "ponytail"].map((a) => at(id, a).filter((r) => r.passed).map(log))).filter((x) => x.length > 1).map(variance)));
for (const share of [0.5, 0.75, 0.9]) for (const n of [4, 5]) {
  let found = 0;
  for (let i = 0; i < N; i++) { const d = effect.map((e) => (1 - share) * e + normal() * noise * Math.sqrt(2 / n)); found += mean(d) / Math.sqrt(variance(d) / d.length) < -2.53; }
  console.log(`Question 1, ${n} repeats, the sentence does ${share * 100}% of the cut: FILE_CUTS_MORE ${Math.round((100 * found) / N)}% of the time`);
}
