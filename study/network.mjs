/** Watches the connection to the API, so that an outage pauses the study instead of counting against a model. */
export function watchNetwork({ check = reach, everyMs = 20_000, now = Date.now, log = console.log } = {}) {
  const outages = []; // [from, to], with to = null while it lasts
  let last = now(), waiting = null, busy = false;
  const isDown = () => outages.at(-1)?.[1] === null;
  async function look() {
    if (busy) return;
    busy = true;
    const up = await check();
    if (!up && !isDown()) { outages.push([last, null]); log("No connection to the API. Waiting, no new runs start."); }
    if (up && isDown()) { outages.at(-1)[1] = now(); log("Connection is back."); waiting?.resolve(); waiting = null; }
    if (up) last = now();
    busy = false;
  }
  const timer = setInterval(look, everyMs);
  return {
    look,
    /** Resolves when the API can be reached. */
    async ready() { await look(); if (isDown()) { waiting ??= Promise.withResolvers(); await waiting.promise; } },
    /** Milliseconds without connection between two moments. */
    downBetween: (from, to) => outages.reduce((s, [a, b]) => s + Math.max(0, Math.min(b ?? now(), to) - Math.max(a, from)), 0),
    stop: () => clearInterval(timer),
  };
}

/** Any HTTP answer counts, even an error: it proves that the API can be reached. */
async function reach() {
  for (let i = 0; i < 2; i++) try { await fetch("https://api.anthropic.com/", { method: "HEAD", signal: AbortSignal.timeout(8000) }); return true; } catch {}
  return false;
}

/** A run that lost the connection is repeated, whatever the arm. One that finished anyway is kept: waiting does not change an answer. */
export function lostConnection(status, error, downMs) {
  if (status === "infra_error") return /Can't reach the API|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN/i.test(error ?? "");
  return status === "time_cap" && downMs >= 30_000;
}
