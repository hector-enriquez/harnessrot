import { test } from "node:test";
import assert from "node:assert/strict";
import { lostConnection, watchNetwork } from "./network.mjs";

test("an outage pauses new runs until the connection is back, and its length is known", async () => {
  let clock = 0, up = true, started = false;
  const n = watchNetwork({ check: async () => up, now: () => clock, everyMs: 1e6, log: () => {} });
  await n.ready();
  up = false; clock = 100_000;
  const next = n.ready().then(() => { started = true; });
  await new Promise((r) => setImmediate(r));
  assert.equal(started, false);
  assert.equal(n.downBetween(50_000, 80_000), 30_000);
  up = true; clock = 400_000;
  await n.look(); await next;
  assert.equal(n.downBetween(0, 1e9), 400_000);
  assert.equal(n.downBetween(400_000, 500_000), 0);
  n.stop();
});
test("only runs that the outage could have spoiled are repeated", () => {
  assert.ok(lostConnection("infra_error", "API Error: Can't reach the API server (ENOTFOUND)", 0));
  assert.ok(lostConnection("time_cap", "", 60_000));
  assert.ok(!lostConnection("time_cap", "", 0));
  assert.ok(!lostConnection("test_fail", "", 60_000));
  assert.ok(!lostConnection("infra_error", "invalid x-api-key", 0));
});
