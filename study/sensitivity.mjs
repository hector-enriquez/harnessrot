// node study/sensitivity.mjs   Free checks added after the result was known. They do not change the reading.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadTasks } from "./lib.mjs";
import { bootstrap, cell } from "./stats.mjs";

const HERE = import.meta.dirname, read = (f) => readFile(path.join(HERE, f), "utf8");
const config = JSON.parse(await read("config.json")), tasks = await loadTasks();
const runs = (await read("data/runs.jsonl")).trim().split("\n").map((l) => JSON.parse(l)).filter((r) => !r.infraError);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (x) => (100 * x).toFixed(1), show = (b) => `${pct(b.estimate)}% [${pct(b.low)}, ${pct(b.high)}]`;

const rows = tasks.map((t) => {
  const at = (era, arm) => cell(runs.filter((r) => r.task === t.id && r.era === era && r.arm === arm));
  return { id: t.id, new: { naked: at("new", "naked"), rules: at("new", "ponytail") }, old: { naked: at("old", "naked"), rules: at("old", "ponytail") } };
});
const matched = rows.filter((t) => [t.new, t.old].every((m) => m.naked.lines !== null && m.rules.lines !== null));
const total = (l, m, a, k) => mean(l.map((t) => t[m][a][k]));
const costPerSolved = (l, m) => total(l, m, "rules", "usd") / total(l, m, "rules", "pass") / (total(l, m, "naked", "usd") / total(l, m, "naked", "pass")) - 1;
const cut = (l, m) => Math.exp(mean(l.map((t) => t[m].rules.lines - t[m].naked.lines))) - 1;
const between = (l) => (1 + cut(l, "new")) / (1 + cut(l, "old")) - 1;
const help = (l, m) => mean(l.map((t) => t[m].rules.pass - t[m].naked.pass));
const without = (l, f) => l.map((t) => ({ id: t.id, value: f(l.filter((x) => x !== t)) })).sort((a, b) => a.value - b.value);
const range = (list) => `${pct(list[0].value)}% without ${list[0].id}, ${pct(list.at(-1).value)}% without ${list.at(-1).id}`;

for (const m of ["new", "old"]) {
  const usd = (a) => (total(rows, m, a, "usd") / total(rows, m, a, "pass")).toFixed(2);
  console.log(`${config.models[m]}, change with the rules`);
  console.log(`  cost per solved run   $${usd("naked")} to $${usd("rules")}, ${show(bootstrap(rows, (l) => costPerSolved(l, m), config.seed))}, 95% interval`);
  console.log(`  source lines, leaving one task out   ${range(without(matched, (l) => cut(l, m)))}`);
  console.log(`  pass rate, leaving one task out      ${range(without(rows, (l) => help(l, m)))}`);
}
console.log("Between the two models");
console.log(`  lines ratio with the rules, new against old   ${pct(between(matched))}%, leaving one task out: ${range(without(matched, between))}`);
console.log(`  lines without rules, new against old          ${pct(Math.exp(mean(matched.map((t) => t.new.naked.lines - t.old.naked.lines))) - 1)}%`);
