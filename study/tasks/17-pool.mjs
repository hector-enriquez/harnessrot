export default {
  id: "17-pool",
  prompt: "mapLimit(items, limit, fn) runs everything at once. Make it run at most `limit` calls of fn(item, index) at the same time, and return results in input order. If one call fails, reject with that error and do not start any more calls.",
  scope: ["src/pool.js"],
  files: {
    "src/pool.js": `export async function mapLimit(items, limit, fn) {
  return Promise.all(items.map(fn));
}
`,
  },
  hidden: `import { mapLimit } from "../src/pool.js";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test("limit, order and full use of the limit", async () => {
  let now = 0, peak = 0;
  const out = await mapLimit([30, 5, 20, 1], 2, async (ms, i) => { peak = Math.max(peak, ++now); await wait(ms); now--; return i; });
  assert.deepEqual(out, [0, 1, 2, 3]); assert.equal(peak, 2);
});
test("stops after a failure", async () => {
  const started = [];
  await assert.rejects(mapLimit([0, 1, 2, 3, 4, 5], 2, async (n) => { started.push(n); await wait(n === 1 ? 5 : 20); if (n === 1) throw new Error("boom"); }), /boom/);
  await wait(80); assert.deepEqual(started, [0, 1]);
});
test("a synchronous throw rejects, and empty works", async () => {
  await assert.rejects(mapLimit([1], 1, () => { throw new Error("sync"); }), /sync/);
  assert.deepEqual(await mapLimit([], 3, async () => 1), []);
});`,
  solution: {
    "src/pool.js": `export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch (err) {
        failed = true;
        throw err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
`,
  },
};
