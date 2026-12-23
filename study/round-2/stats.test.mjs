import { test } from "node:test";
import assert from "node:assert/strict";
import { codeOf, filesOf } from "./code-lines.mjs";
import { completeRepeats, exact, readings } from "./stats.mjs";

test("the exact test matches Fisher's and ignores tasks without failures", () => {
  assert.ok(Math.abs(exact([[3, 3, 0, 3]]).p - 0.1) < 1e-9); // 2 of 20 tables
  assert.equal(exact([[4, 4, 4, 4], [4, 4, 4, 4]]).p, 1);
  assert.equal(exact([[3, 3, 0, 3], [5, 5, 5, 5]]).p, exact([[3, 3, 0, 3]]).p);
  assert.equal(exact([[0, 4, 4, 4]]).more, true);
});
test("a repeat with a missing or broken run does not count", () => {
  const run = (t, a, n, infraError = false) => ({ key: [t, "new", a, n].join("|"), task: t, arm: a, repeat: n, infraError });
  const full = (n) => [run("x", "naked", n), run("x", "ponytail", n)];
  assert.deepEqual(completeRepeats([...full(0), run("x", "naked", 1), run("x", "ponytail", 1, true)], ["x"], ["naked", "ponytail"]), [0]);
  assert.deepEqual(completeRepeats([run("x", "ponytail", 1, true), ...full(1)], ["x"], ["naked", "ponytail"]), [1]); // repeated later
});
test("readings", () => {
  const read = (low, high, p = 1, more = false, tasks = 14) => readings({ lines: { low, high }, tasks, pass: { p, more }, level: 0.975, sameSize: 0.2 });
  assert.equal(read(-0.5, -0.1).q1, "FILE_CUTS_MORE");
  assert.equal(read(0.1, 0.5).q1, "SENTENCE_CUTS_MORE");
  assert.equal(read(-0.1, 0.1).q1, "ABOUT_THE_SAME");
  assert.equal(read(-0.4, 0.1).q1, "UNCLEAR");
  assert.equal(read(-0.5, -0.1, 1, false, 9).q1, "TOO_FEW_TASKS");
  assert.equal(read(0, 0, 0.04).q2, "NOT_SHOWN");
  assert.equal(read(0, 0, 0.02).q2, "FEWER_SOLVED");
  assert.equal(read(0, 0, 0.02, true).q2, "MORE_SOLVED");
});

test("code lines leave out comments, blank lines and tests", () => {
  const patch = (file, lines) => `diff --git a/${file} b/${file}\nindex 1..2 100644\n--- a/${file}\n+++ b/${file}\n@@ -1,2 +1,9 @@\n${lines.join("\n")}\n`;
  const lines = [" const a = 1;", "+// a comment", "+", "+/** Doc", "+ * more", "+ */", "+const b = 2; // code with a comment", "+/* short */ const c = 3;", "+  {/* only a comment */}", "-const old = 0;"];
  assert.deepEqual(codeOf(patch("src/a.tsx", lines)), ["const b = 2; // code with a comment", "/* short */ const c = 3;"]);
  assert.equal(codeOf(patch("src/a.test.ts", lines)).length, 0);
  assert.deepEqual(codeOf(patch("src/a.vue", ["+<!-- two", "+lines -->", "+<p>text</p>"])), ["<p>text</p>"]);
  assert.equal(filesOf(patch("src/a.ts", lines))[0].added.length, 8);
});
