import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, bootstrap, unseenLoss, verdict } from "./stats.mjs";
const cell = (pass, usd = 1) => ({ pass, usd });
const make = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const flat = (oldN, oldR, newN, newR, usd = 1) => () => ({ old: { naked: cell(oldN), rules: cell(oldR, usd) }, new: { naked: cell(newN), rules: cell(newR, usd) } });

test("all ties never count as safe to remove with few tasks", () => {
  for (const n of [3, 20, 35]) assert.notEqual(analyze(make(n, flat(1, 1, 1, 1)), 0.1, 1).models.new.verdict, "SAFE_TO_REMOVE");
  assert.equal(analyze(make(36, flat(1, 1, 1, 1)), 0.1, 1).models.new.verdict, "SAFE_TO_REMOVE");
});
test("rule of three", () => assert.ok(Math.abs(unseenLoss(20) - 0.168) < 0.001));
test("ties that cost more are flagged, not called safe", () => {
  assert.equal(analyze(make(20, flat(1, 1, 1, 1, 1.3)), 0.1, 1).models.new.verdict, "NO_SIGNAL_WITH_COST");
});
test("decay: helped the old model, does nothing for the new one", () => {
  const r = analyze(make(20, (i) => flat(i < 10 ? 0 : 1, 1, 1, 1)()), 0.1, 1);
  assert.equal(r.models.old.verdict, "USEFUL");
  assert.equal(r.decayVerdict, "DECAYED");
  assert.equal(r.decay.estimate, 0.5);
});
test("harmful and too few tasks", () => {
  assert.equal(verdict({ low: 0.1, high: 0.4 }, 20, 0.1), "HARMFUL");
  assert.equal(verdict({ low: 0.1, high: 0.4 }, 5, 0.1), "INCONCLUSIVE");
  assert.equal(analyze(make(5, flat(0, 1, 1, 1)), 0.1, 1).decayVerdict, "TOO_FEW_TASKS");
});
test("same seed, same interval", () => {
  const rows = make(20, (i) => i % 3), s = (r) => r.reduce((a, b) => a + b) / r.length;
  assert.deepEqual(bootstrap(rows, s, 7), bootstrap(rows, s, 7));
});
