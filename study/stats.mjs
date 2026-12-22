const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 95% percentile bootstrap over tasks. `rows` has one entry per task; `stat` turns rows into a number. */
export function bootstrap(rows, stat, seed = 1, B = 10_000) {
  const random = rng(seed);
  const draws = Array.from({ length: B }, () => stat(rows.map(() => rows[Math.floor(random() * rows.length)]))).sort((a, b) => a - b);
  return { estimate: stat(rows), low: draws[Math.floor(0.025 * B)], high: draws[Math.ceil(0.975 * B) - 1] };
}

/** With zero losses in n tasks, losses this frequent are still compatible with the data (one-sided 97.5%). */
export const unseenLoss = (n) => 1 - 0.025 ** (1 / n);

/** effect = pass rate without the rules minus pass rate with them. */
export function verdict(effect, n, margin, extraCost) {
  if (n >= 10 && effect.low > 0) return "HARMFUL";
  if (n >= 10 && effect.high < 0) return "USEFUL";
  if (effect.low > -margin && unseenLoss(n) <= margin) return "SAFE_TO_REMOVE";
  if (extraCost && extraCost.low > 0) return "NO_SIGNAL_WITH_COST";
  return "INCONCLUSIVE";
}

/** tasks: [{ old: { naked: {pass,usd}, rules: {pass,usd} }, new: {...} }], each value a mean over repeats. */
export function analyze(tasks, margin, seed) {
  const out = { tasks: tasks.length, margin, unseenLoss: unseenLoss(tasks.length), models: {} };
  for (const m of ["old", "new"]) {
    const removal = bootstrap(tasks, (r) => mean(r.map((t) => t[m].naked.pass - t[m].rules.pass)), seed);
    const extraCost = bootstrap(tasks, (r) => mean(r.map((t) => t[m].rules.usd)) / mean(r.map((t) => t[m].naked.usd)) - 1, seed);
    out.models[m] = {
      nakedPass: mean(tasks.map((t) => t[m].naked.pass)), rulesPass: mean(tasks.map((t) => t[m].rules.pass)),
      removal, extraCost, verdict: verdict(removal, tasks.length, margin, extraCost),
    };
  }
  // The headline: how much of the rules' help was lost between models. Positive means decay.
  out.decay = bootstrap(tasks, (r) => mean(r.map((t) => (t.old.rules.pass - t.old.naked.pass) - (t.new.rules.pass - t.new.naked.pass))), seed);
  out.decayVerdict = tasks.length < 10 ? "TOO_FEW_TASKS" : out.decay.low > 0 ? "DECAYED" : out.decay.high < 0 ? "MORE_USEFUL_NOW" : "NO_CHANGE_DETECTED";
  return out;
}
