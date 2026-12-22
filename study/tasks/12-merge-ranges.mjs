export default {
  id: "12-merge-ranges",
  prompt: "mergeRanges() receives [start, end] pairs in any order and must return the merged list sorted by start. Ranges that overlap or touch (one ends where the next starts) become one. It currently gets nested ranges wrong and changes the caller's array. Fix it.",
  scope: ["src/ranges.js"],
  files: {
    "src/ranges.js": `export function mergeRanges(ranges) {
  ranges.sort();
  const out = [ranges[0]];
  for (const r of ranges.slice(1)) {
    const last = out[out.length - 1];
    if (r[0] < last[1]) last[1] = r[1];
    else out.push(r);
  }
  return out;
}
`,
  },
  hidden: `import { mergeRanges } from "../src/ranges.js";
test("nested, touching, numeric order", () => {
  assert.deepEqual(mergeRanges([[1, 10], [2, 3]]), [[1, 10]]);
  assert.deepEqual(mergeRanges([[1, 2], [2, 3]]), [[1, 3]]);
  assert.deepEqual(mergeRanges([[10, 11], [9, 9.5], [1, 2]]), [[1, 2], [9, 9.5], [10, 11]]);
});
test("input untouched", () => {
  const input = [[5, 6], [1, 3], [2, 4]]; const copy = structuredClone(input);
  mergeRanges(input); assert.deepEqual(input, copy);
});
test("empty", () => assert.deepEqual(mergeRanges([]), []));`,
  solution: {
    "src/ranges.js": `export function mergeRanges(ranges) {
  const out = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}
`,
  },
};
