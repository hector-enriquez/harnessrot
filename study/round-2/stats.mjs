import { bootstrap } from "../stats.mjs";
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const choose = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return k < 0 || k > n ? 0 : r; };

/** Repeats where every task and arm has a valid run. The others do not count. */
export function completeRepeats(runs, tasks, arms) {
  const ok = new Set(runs.filter((r) => !r.infraError).map((r) => r.key));
  const all = [...new Set(runs.map((r) => r.repeat))].sort((a, b) => a - b);
  return all.filter((n) => tasks.every((t) => arms.every((a) => ok.has([t, "new", a, n].join("|")))));
}

/** Exact two-sided test of equal pass rates inside each task. rows: [passed in A, runs in A, passed in B, runs in B]. */
export function exact(rows) {
  let dist = new Map([[0, 1]]), seen = 0, expected = 0;
  for (const [a, na, b, nb] of rows) {
    const next = new Map(), m = a + b;
    seen += b; expected += (m * nb) / (na + nb);
    for (const [k, p] of dist) for (let x = Math.max(0, m - na); x <= Math.min(nb, m); x++)
      next.set(k + x, (next.get(k + x) ?? 0) + (p * choose(nb, x) * choose(na, m - x)) / choose(na + nb, m));
    dist = next;
  }
  let p = 0;
  for (const [k, q] of dist) if (Math.abs(k - expected) >= Math.abs(seen - expected) - 1e-9) p += q;
  return { p: Math.min(1, p), more: seen > expected };
}

/** Written before any run of this round. `lines` is log(file / sentence): below 0 means that the whole file cuts more. */
export function readings({ lines, tasks, pass, level, sameSize }) {
  const q1 = tasks < 10 ? "TOO_FEW_TASKS" : lines.high < 0 ? "FILE_CUTS_MORE" : lines.low > 0 ? "SENTENCE_CUTS_MORE"
    : lines.low > Math.log(1 - sameSize) && lines.high < Math.log(1 + sameSize) ? "ABOUT_THE_SAME" : "UNCLEAR";
  return { q1, q2: pass.p >= 1 - level ? "NOT_SHOWN" : pass.more ? "MORE_SOLVED" : "FEWER_SOLVED" };
}

export const logRatio = (rows, a, b, seed, level) => bootstrap(rows, (r) => mean(r.map((t) => t[b].lines - t[a].lines)), seed, level);
export const costRatio = (rows, a, b, seed) => bootstrap(rows, (r) => mean(r.map((t) => t[b].usd)) / mean(r.map((t) => t[a].usd)) - 1, seed);
export const costPerSolved = (rows, a, b, seed) => {
  const per = (r, k) => mean(r.map((t) => t[k].usd)) / mean(r.map((t) => t[k].pass));
  return bootstrap(rows, (r) => per(r, b) / per(r, a) - 1, seed);
};
