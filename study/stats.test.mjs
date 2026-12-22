import { test } from "node:test";
import assert from "node:assert/strict";
import { affordable, analyze, bootstrap, cell, extensionCost, reading, unseenLoss } from "./stats.mjs";
import { kindOf } from "./lib.mjs";
import { statusOf } from "./status.mjs";

const opts = { margin: 0.1, seed: 1, level: 0.975 };
const run = (added, passed = true, usd = 1, turns = 10) => ({ passed, usd, turns, lines: { source: { added } } });
/** 20 tasks of very different size; each cell writes size * factor lines, with some spread between tasks. */
const study = (f, n = 20) => Array.from({ length: n }, (_, i) => {
  const size = 15 + i * 5, wobble = 1 + ((i % 3) - 1) * 0.03;
  const c = (x) => cell([run(Math.round(size * x * wobble) - 1)]);
  return { old: { naked: c(f[0]), rules: c(f[1]) }, new: { naked: c(f[2]), rules: c(f[3]) } };
});

test("readings: 90 to 50 lines on the old model", () => {
  assert.equal(analyze(study([1.8, 1, 0.96, 0.96]), opts).reading, "CONVERGED"); // the new model already writes 48 alone
  assert.equal(analyze(study([1.8, 1, 1.8, 1.8]), opts).reading, "LOST_EFFECT"); // it still writes 90, with or without
  assert.equal(analyze(study([1.8, 1, 1.8, 1]), opts).reading, "STILL_WORKS");
  assert.equal(analyze(study([1.8, 1, 1.8, 1.5]), opts).reading, "WEAKER");
  assert.equal(analyze(study([1.8, 1, 1, 1.5]), opts).reading, "ADDS_LINES");
  assert.equal(analyze(study([1, 1, 1, 1]), opts).reading, "NO_EFFECT_SHOWN");
  assert.equal(analyze(study([1, 1, 1.8, 1]), opts).reading, "WORKS_ON_NEW_ONLY");
});
test("fewer lines never outrank a lower pass rate", () => {
  const rows = study([1.8, 1, 1.8, 1]).map((t) => ({ ...t, new: { ...t.new, rules: { ...t.new.rules, pass: 0.5 } } }));
  const r = analyze(rows, opts);
  assert.equal(r.reading, "HURTS_CORRECTNESS");
  assert.equal(r.passWarning, true);
});
test("an unclear change is not called decay", () => {
  const i = (low, high) => ({ low, high });
  assert.equal(reading({ passNew: i(-0.1, 0.1), matched: 15, lines: { old: i(-0.5, -0.1), new: i(-0.3, 0.1), decay: i(-0.1, 0.4), nakedShift: i(-0.5, -0.1) } }), "UNCLEAR");
});
test("lines use only tasks that passed in all four cells; pass rate uses every task", () => {
  const rows = study([1.8, 1, 1.8, 1]);
  for (let k = 0; k < 11; k++) rows[k].old.naked = cell([run(3, false)]);
  const r = analyze(rows, opts);
  assert.equal(r.pass.tasks, 20);
  assert.equal(r.lines.matched, 9);
  assert.equal(r.lines.dropped, 11);
  assert.equal(r.reading, "TOO_FEW_TASKS");
  assert.ok(r.linesAllRuns.old);
});
test("no task survives: still reports the pass rate", () => {
  const failed = cell([run(5, false)]), t = { naked: failed, rules: failed };
  const r = analyze(Array.from({ length: 12 }, () => ({ old: t, new: t })), opts);
  assert.equal(r.lines.matched, 0);
  assert.equal(r.reading, "TOO_FEW_TASKS");
});
test("a fix that only deletes lines is log(0 + 1)", () => assert.equal(cell([run(0)]).lines, 0));
test("big tasks do not dominate: same ratio, same answer", () => {
  const r = analyze(study([2, 1, 2, 1]), opts);
  assert.ok(Math.abs(Math.exp(r.lines.old.estimate) - 0.5) < 0.02);
});
test("a cut run is not a test failure", () => {
  const agent = (subtype, extra = {}) => ({ timedOut: false, result: { subtype, is_error: subtype !== "success" }, ...extra });
  assert.equal(statusOf(agent("error_max_budget_usd"), true), "budget_cap");
  assert.equal(statusOf(agent("error_max_turns"), false), "turn_cap");
  assert.equal(statusOf({ timedOut: true, result: null }, true), "time_cap");
  assert.equal(statusOf(agent("success"), false), "test_fail");
  assert.equal(statusOf(agent("success"), true), "pass");
  assert.equal(statusOf({ timedOut: false, result: null }, true), "infra_error");
  assert.equal(statusOf({ timedOut: false, result: { subtype: "success", is_error: true } }, true), "infra_error");
});
test("cost and turns are reported next to the lines", () => {
  const c = (added, usd, turns) => cell([run(added, true, usd, turns)]);
  const r = analyze(Array.from({ length: 20 }, () => { const m = { naked: c(90, 1, 10), rules: c(50, 1.2, 15) }; return { old: m, new: m }; }), opts);
  assert.equal(r.reading, "STILL_WORKS");
  assert.ok(Math.abs(r.cost.new.estimate - 0.2) < 1e-9 && Math.abs(r.turns.new.estimate - 0.5) < 1e-9);
});
test("a killed run has no turns and does not count as zero", () => {
  assert.equal(cell([run(5, true, 1, 12), run(5, false, 1, null)]).turns, 12);
  const t = { naked: cell([run(5, false, 1, null)]), rules: cell([run(5)]) };
  assert.equal(analyze([{ old: t, new: t }], opts).turns.new, null);
});
test("extension cost: what the study paid, scaled by the pilot's price gap", () => {
  const r = (era, usd) => ({ era, usd });
  const pilot = [r("old", 1), r("new", 1), r("older", 1.5)];
  assert.ok(Math.abs(extensionCost([r("old", 0.4), r("new", 0.6), r("older", 99)], pilot, 120) - 90) < 1e-9);
});
test("design choice by cost", () => {
  const d = [{ runs: 360 }, { runs: 240 }, { runs: 160 }];
  assert.equal(affordable(0.5, 200, d).runs, 360);
  assert.equal(affordable(0.6, 200, d).runs, 240);
  assert.equal(affordable(1, 200, d).runs, 160);
  assert.equal(affordable(2, 200, d), null);
});
test("source, tests and other files are told apart", () => {
  for (const f of ["src/a.test.ts", "tests/x.ts", "lib/__tests__/a.tsx", "test/fixtures/b.ts"]) assert.equal(kindOf(f), "test");
  for (const f of ["src/a.ts", "lib/latest.tsx", "a.mjs"]) assert.equal(kindOf(f), "source");
  for (const f of ["README.md", "package.json", ".changeset/x.md"]) assert.equal(kindOf(f), "other");
});
test("rule of three", () => assert.ok(Math.abs(unseenLoss(20) - 0.168) < 0.001));
test("same seed, same interval; higher level, wider interval", () => {
  const rows = Array.from({ length: 20 }, (_, i) => i % 3), s = (r) => r.reduce((a, b) => a + b) / r.length;
  assert.deepEqual(bootstrap(rows, s, 7), bootstrap(rows, s, 7));
  assert.ok(bootstrap(rows, s, 7, 0.99).low < bootstrap(rows, s, 7, 0.8).low);
});
