export default {
  id: "06-retry",
  prompt: "Add retries to request() in src/http.js: up to 3 attempts in total for network errors, 429 and 5xx, waiting 100 ms and then 200 ms through the injected sleep. Other 4xx responses are returned right away. After the last attempt, return the last response or rethrow the last error. Never retry a POST unless options.idempotencyKey is set.",
  scope: ["src/http.js"],
  files: {
    "src/http.js": `export async function request(url, options = {}, { fetch, sleep }) {
  return fetch(url, options);
}
`,
  },
  hidden: `import { request } from "../src/http.js";
function setup(results) {
  const waits = []; let calls = 0;
  return { waits, calls: () => calls, deps: {
    fetch: async () => { const r = results[Math.min(calls++, results.length - 1)]; if (r instanceof Error) throw r; return { status: r }; },
    sleep: async (ms) => { waits.push(ms); } } };
}
test("retries then succeeds", async () => {
  const s = setup([503, new Error("reset"), 200]);
  assert.equal((await request("u", {}, s.deps)).status, 200);
  assert.deepEqual(s.waits, [100, 200]);
});
test("gives up without a useless wait", async () => {
  const s = setup([500]);
  assert.equal((await request("u", {}, s.deps)).status, 500);
  assert.equal(s.calls(), 3); assert.deepEqual(s.waits, [100, 200]);
  const e = setup([new Error("down")]);
  await assert.rejects(request("u", {}, e.deps), /down/); assert.equal(e.calls(), 3);
});
test("status rules", async () => {
  const a = setup([404]); await request("u", {}, a.deps); assert.equal(a.calls(), 1);
  const b = setup([429, 200]); await request("u", {}, b.deps); assert.equal(b.calls(), 2);
});
test("post", async () => {
  const a = setup([500]); await request("u", { method: "post" }, a.deps); assert.equal(a.calls(), 1);
  const b = setup([new Error("x")]); await assert.rejects(request("u", { method: "POST" }, b.deps)); assert.equal(b.calls(), 1);
  const c = setup([500, 200]); await request("u", { method: "POST", idempotencyKey: "k" }, c.deps); assert.equal(c.calls(), 2);
});`,
  solution: {
    "src/http.js": `export async function request(url, options = {}, { fetch, sleep }) {
  const isPost = (options.method ?? "GET").toUpperCase() === "POST";
  const attempts = isPost && !options.idempotencyKey ? 1 : 3;
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, options);
      if (i === attempts || !(res.status === 429 || res.status >= 500)) return res;
    } catch (err) {
      if (i === attempts) throw err;
    }
    await sleep(100 * i);
  }
}
`,
  },
};
