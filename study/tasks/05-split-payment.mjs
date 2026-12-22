export default {
  id: "05-split-payment",
  prompt: "splitPayment(cents, parts) must return whole cents that add up exactly to the total, with parts differing by at most one cent and the larger parts first. Credit notes are negative and must work the same way, larger absolute amounts first. Throw a RangeError if parts is not a positive integer.",
  scope: ["src/split.js"],
  files: {
    "src/split.js": `export function splitPayment(cents, parts) {
  return Array(parts).fill(Math.round(cents / parts));
}
`,
  },
  hidden: `import { splitPayment } from "../src/split.js";
test("adds up, larger first", () => {
  assert.deepEqual(splitPayment(100, 3), [34, 33, 33]);
  assert.deepEqual(splitPayment(2, 3), [1, 1, 0]);
});
test("credits", () => {
  assert.deepEqual(splitPayment(-100, 3), [-34, -33, -33]);
});
test("invalid parts", () => {
  for (const p of [0, -1, 1.5, NaN]) assert.throws(() => splitPayment(100, p), RangeError);
});`,
  solution: {
    "src/split.js": `export function splitPayment(cents, parts) {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError("parts must be a positive integer");
  const base = Math.trunc(cents / parts);
  const extra = Math.abs(cents % parts);
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? Math.sign(cents) : 0));
}
`,
  },
};
