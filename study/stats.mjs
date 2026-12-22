const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Percentile bootstrap over tasks. `rows` has one entry per task; `stat` turns rows into a number. */
export function bootstrap(rows, stat, seed = 1, level = 0.95, B = 10_000) {
  const random = rng(seed), tail = (1 - level) / 2;
  const draws = Array.from({ length: B }, () => stat(rows.map(() => rows[Math.floor(random() * rows.length)]))).sort((a, b) => a - b);
  return { estimate: stat(rows), low: draws[Math.floor(tail * B)], high: draws[Math.ceil((1 - tail) * B) - 1] };
}

/** With zero losses in n tasks, losses this frequent are still compatible with the data (one-sided 97.5%). */
export const unseenLoss = (n) => 1 - 0.025 ** (1 / n);

export const MIN_TASKS = 10;
const ARMS = ["naked", "rules"], ERAS = ["old", "new"];

/** One cell of one task, from its runs. Lines come from passing runs only; allLines uses every run. A killed run reports no turns. */
export function cell(runs) {
  const log = (l) => (l.length ? mean(l.map((r) => Math.log(r.lines.source.added + 1))) : null);
  return { pass: mean(runs.map((r) => +r.passed)), usd: mean(runs.map((r) => r.usd)), turns: mean(runs.map((r) => r.turns).filter((n) => n != null)), lines: log(runs.filter((r) => r.passed)), allLines: log(runs) };
}

/**
 * How to read one rule file. Written before any run on these tasks; the order matters.
 * `lines` are log ratios (with rules / without): below 0 means the rules cut lines.
 */
export function reading({ passNew, lines, matched }) {
  if (passNew.high < 0) return "HURTS_CORRECTNESS"; // the rules lower the pass rate on the new model
  if (matched < MIN_TASKS || !lines) return "TOO_FEW_TASKS";
  const cutsOld = lines.old.high < 0, cutsNew = lines.new.high < 0, less = lines.decay.low > 0;
  if (lines.new.low > 0) return "ADDS_LINES";
  if (cutsOld && cutsNew) return less ? "WEAKER" : "STILL_WORKS";
  if (cutsOld) return !less ? "UNCLEAR" : lines.nakedShift.high < 0 ? "CONVERGED" : "LOST_EFFECT";
  return cutsNew ? "WORKS_ON_NEW_ONLY" : "NO_EFFECT_SHOWN";
}

/** tasks: [{ old: { naked: cell, rules: cell }, new: {...} }] */
export function analyze(tasks, { margin, seed, level }) {
  const boot = (rows, stat, l = level) => bootstrap(rows, stat, seed, l);
  const help = (t, m) => t[m].rules.pass - t[m].naked.pass;
  const out = { level, pass: { tasks: tasks.length, unseenLoss: unseenLoss(tasks.length) }, cost: {}, turns: {} };
  // Relative change with the rules, on every run. Secondary, so 95%.
  const ratio = (key, m) => {
    const rows = tasks.filter((t) => ARMS.every((a) => Number.isFinite(t[m][a][key])));
    return rows.length ? boot(rows, (r) => mean(r.map((t) => t[m].rules[key])) / mean(r.map((t) => t[m].naked[key])) - 1, 0.95) : null;
  };

  // Co-primary 1: pass rate on every task, nothing filtered.
  for (const m of ERAS) {
    out.pass[m] = { naked: mean(tasks.map((t) => t[m].naked.pass)), rules: mean(tasks.map((t) => t[m].rules.pass)), help: boot(tasks, (r) => mean(r.map((t) => help(t, m)))) };
    out.cost[m] = ratio("usd", m);
    out.turns[m] = ratio("turns", m);
  }
  out.pass.decay = boot(tasks, (r) => mean(r.map((t) => help(t, "old") - help(t, "new"))));

  // Co-primary 2: lines added, on the tasks that passed at least once in all four cells.
  const lines = (rows, key) => {
    if (!rows.length) return null;
    const cut = (t, m) => t[m].rules[key] - t[m].naked[key];
    return {
      old: boot(rows, (r) => mean(r.map((t) => cut(t, "old")))), new: boot(rows, (r) => mean(r.map((t) => cut(t, "new")))),
      decay: boot(rows, (r) => mean(r.map((t) => cut(t, "new") - cut(t, "old")))),
      nakedShift: boot(rows, (r) => mean(r.map((t) => t.new.naked[key] - t.old.naked[key]))),
    };
  };
  const survivors = tasks.filter((t) => ERAS.every((m) => ARMS.every((a) => t[m][a].lines !== null)));
  const matched = lines(survivors, "lines");
  out.lines = { matched: survivors.length, dropped: tasks.length - survivors.length, ...matched };
  out.linesAllRuns = lines(tasks, "allLines"); // sensitivity check: no filter, so no survivorship
  out.reading = reading({ passNew: out.pass.new.help, lines: matched, matched: survivors.length });
  out.passWarning = out.pass.new.help.estimate < -margin; // fewer lines are not a win if this is true
  return out;
}

/**
 * Whether the optional older model runs. It looks at money only, never at a result.
 * Cost per run: what the main study really paid, times how much dearer the older model was in the pilot.
 */
export function extensionCost(mainRuns, pilotRuns, runsNeeded) {
  const usd = (l) => mean(l.map((r) => r.usd)), older = (r) => r.era === "older";
  return usd(mainRuns.filter((r) => !older(r))) * (usd(pilotRuns.filter(older)) / usd(pilotRuns.filter((r) => !older(r)))) * runsNeeded;
}

/** Largest design that fits the money left, in a fixed order. Keeps 10% aside. */
export function affordable(usdPerRun, balance, designs) {
  return designs.find((d) => d.runs * usdPerRun <= balance * 0.9) ?? null;
}
