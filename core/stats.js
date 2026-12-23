// The statistics of `decay`, the same as in the launch study. Pure functions.
export const MIN_TASKS = 10;
/** With fewer tasks that changed, an exact test cannot reach 5% even if all of them agree. */
export const MIN_MOVED = 6;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Percentile bootstrap that resamples tasks, not runs. `stat` turns rows into a number. */
export function bootstrap(rows, stat, { level = 0.95, seed = 1, draws = 10_000 } = {}) {
  if (!rows.length) return null;
  const random = rng(seed), tail = (1 - level) / 2;
  const all = Array.from({ length: draws }, () => stat(rows.map(() => rows[Math.floor(random() * rows.length)]))).sort((a, b) => a - b);
  return { estimate: stat(rows), low: all[Math.floor(tail * draws)], high: all[Math.ceil((1 - tail) * draws) - 1], tasks: rows.length };
}

/** With zero losses in n tasks, losses this frequent are still compatible with the data. */
export const unseenLoss = (n) => 1 - 0.025 ** (1 / n);

/** One task on one model, with or without rules. Lines come from the runs that passed, and cost from those that reported it. */
export function cell(runs) {
  const good = runs.filter((r) => r.passed), paid = runs.filter((r) => r.usdKnown !== false), turns = runs.map((r) => r.turns).filter((n) => n != null);
  return { pass: mean(runs.map((r) => +r.passed)), usd: paid.length ? mean(paid.map((r) => r.usd)) : null, turns: turns.length ? mean(turns) : null, lines: good.length ? mean(good.map((r) => Math.log(r.lines + 1))) : null };
}

/** What the rules change on one model. rows: [{ without: cell, with: cell }]. Pass rate in points, the rest as a relative change. */
function effectOn(rows) {
  const ratio = (key) => bootstrap(rows.filter((t) => t.without[key] !== null && t.with[key] !== null), (r) => mean(r.map((t) => t.with[key])) / mean(r.map((t) => t.without[key])) - 1);
  return { without: mean(rows.map((t) => t.without.pass)), with: mean(rows.map((t) => t.with.pass)), pass: { ...bootstrap(rows, (r) => mean(r.map((t) => t.with.pass - t.without.pass)), { level: 0.975 }), moved: rows.filter((t) => t.with.pass !== t.without.pass).length }, cost: ratio("usd"), turns: ratio("turns") };
}

/** Should you keep the rules on the new model? The order matters, and it was fixed before anyone ran this. */
export function verdict({ pass, lines, cost }, margin) {
  if (!pass || pass.tasks < MIN_TASKS) return "INCONCLUSIVE";
  if (pass.high < 0 && pass.moved >= MIN_MOVED) return "HARMFUL";
  if (pass.low > 0 && pass.moved >= MIN_MOVED) return "USEFUL";
  if ((lines?.tasks >= MIN_TASKS && lines.high < 0) || (cost?.tasks >= MIN_TASKS && cost.high < 0)) return "SAVES";
  if (pass.high < margin && unseenLoss(pass.tasks) <= margin) return "SAFE_TO_REMOVE";
  return cost?.tasks >= MIN_TASKS && cost.low > 0 ? "NO_SIGNAL_WITH_COST" : "INCONCLUSIVE";
}

/**
 * tasks: [{ new: { without, with }, old?: { without, with } }], only tasks with every cell.
 * Lines compare the tasks that passed at least once in every cell, so that both models are measured on the same ones.
 */
export function analyze(tasks, { margin }) {
  const models = tasks[0]?.old ? ["old", "new"] : ["new"], out = { tasks: tasks.length };
  if (!tasks.length) return out;
  const solved = tasks.filter((t) => models.every((m) => t[m].without.lines !== null && t[m].with.lines !== null));
  const cut = (t, m) => t[m].with.lines - t[m].without.lines, log = (f) => bootstrap(solved, (r) => mean(r.map(f)), { level: 0.975 });
  const percent = (b) => b && { ...b, estimate: Math.exp(b.estimate) - 1, low: Math.exp(b.low) - 1, high: Math.exp(b.high) - 1 };
  for (const m of models) out[m] = { ...effectOn(tasks.map((t) => t[m])), lines: percent(log((t) => cut(t, m))) };
  out.verdict = verdict(out.new, margin);
  if (!out.old) return out;
  const help = (t, m) => t[m].with.pass - t[m].without.pass, clear = (b) => b?.tasks >= MIN_TASKS && (b.low > 0 || b.high < 0);
  const pass = bootstrap(tasks, (r) => mean(r.map((t) => help(t, "old") - help(t, "new"))), { level: 0.975 }), lines = log((t) => cut(t, "new") - cut(t, "old"));
  const helped = { pass: clear(out.old.pass) && out.old.pass.low > 0 && out.old.pass.moved >= MIN_MOVED, lines: clear(out.old.lines) && out.old.lines.high < 0 };
  const lost = (helped.pass && pass.low > 0) || (helped.lines && lines.low > 0);
  out.decay = { pass, lines: percent(lines), found: lost ? "DECAYED" : helped.pass || helped.lines ? "NOT_FOUND" : tasks.length < MIN_TASKS ? "TOO_FEW_TASKS" : "NOTHING_TO_LOSE" };
  return out;
}
