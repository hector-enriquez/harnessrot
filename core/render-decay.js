import { MIN_TASKS } from "./stats.js";

const usd = (n) => "$" + n.toFixed(2);
const count = (n) => `${n} ${n === 1 ? "task" : "tasks"}`;
const signed = (n, unit) => `${n > 0 ? "+" : ""}${(n * 100).toFixed(0)}${unit}`.replace(/^[+-]0(?=\D)/, "0");
/** With few tasks a range looks far more certain than it is, so there is none. */
const range = (b, unit) => (b ? signed(b.estimate, unit).padStart(5) + (b.tasks < MIN_TASKS ? "" : `  (${signed(b.low, unit)} to ${signed(b.high, unit)})`) : "no data");

const VERDICT = {
  HARMFUL: ["The rules hurt.", "Fewer tasks are solved with them. Remove them, or find the part that does it."],
  USEFUL: ["The rules help.", "More tasks are solved with them. Keep them."],
  SAVES: ["The rules save work.", "No clear change in the tasks solved, and the answers are shorter or cheaper."],
  SAFE_TO_REMOVE: ["The rules look safe to remove.", "No loss as large as your margin would go unseen with this many tasks."],
  NO_SIGNAL_WITH_COST: ["No benefit seen, and the rules cost more.", "Not proof that they do nothing: more tasks could show a small benefit."],
  INCONCLUSIVE: ["No clear answer.", "The rules may help, hurt or do nothing: these tasks cannot tell."],
};

export function renderDecay(r, { color = false } = {}) {
  const bold = (s) => (color ? `\x1b[1m${s}\x1b[0m` : s), dim = (s) => (color ? `\x1b[2m${s}\x1b[0m` : s);
  const out = ["", bold("harnessrot decay") + dim(`  ${r.rules}, ${r.done} of ${r.planned} runs, ${r.usdIsMost ? "at most " : ""}${usd(r.usd)}`), ""];
  if (!r.new) return [...out, "No task has all its runs yet.", ""].join("\n");
  if (r.verdict) {
    const [title, text] = VERDICT[r.verdict];
    out.push(bold(`${title} (${r.verdict}, on ${r.models.new})`), `  ${text}`);
    if (r.verdict === "INCONCLUSIVE" && r.tasks < MIN_TASKS) out.push(`  A verdict needs at least ${MIN_TASKS} tasks, and this plan has ${r.tasks}.`);
    if (r.verdict !== "HARMFUL" && r.new.pass.estimate < -r.margin) out.push(bold("  Careful: fewer tasks were solved with the rules, by more than your margin. It can still be chance."));
  } else out.push(bold("Not finished: no verdict yet."), "  These numbers will change. Deciding when to stop by looking at them would spoil the test.");
  for (const era of ["new", "old"]) {
    const m = r[era];
    if (!m) continue;
    out.push("", bold(r.models[era]) + dim("  what changes with the rules"));
    out.push(`  tasks solved   ${range(m.pass, " pts")}   ${(m.without * 100).toFixed(0)}% without, ${(m.with * 100).toFixed(0)}% with`);
    out.push(`  lines of code  ${range(m.lines, "%")}${m.lines ? `   on ${count(m.lines.tasks)} solved in every case` : ""}`, `  cost           ${range(m.cost, "%")}`, `  turns          ${range(m.turns, "%")}`);
  }
  const d = r.decay;
  if (d?.found) out.push("", bold({
    DECAYED: `Decay found: the rules helped ${r.models.old} more than they help ${r.models.new}.`, NOT_FOUND: `No decay found: the rules did something for ${r.models.old}, and no clear part of it was lost.`,
    NOTHING_TO_LOSE: `No decay to measure: the rules had no clear benefit on ${r.models.old} either.`, TOO_FEW_TASKS: "Too few tasks to look for decay.",
  }[d.found]));
  out.push("", dim(`  Averages of ${count(r.tasks)}. ${r.tasks < MIN_TASKS ? "Too few to say how far chance can move them." : "In brackets, the range that the data cannot rule out."}`), dim("  It measures this file on these tasks, alone, without your other rules, skills, hooks or MCP servers."));
  const notes = [];
  if (r.cut) notes.push(`Runs cut by a limit, counted as not solved: ${r.cut}`);
  if (r.broke) notes.push(`Runs that broke twice, counted as not solved: ${r.broke}`);
  if (r.errors) notes.push(`Errors, where only the cost counts: ${r.errors}`);
  if (r.versions.length > 1) notes.push(`Claude Code changed during the test: ${r.versions.join(", ")}`);
  if (notes.length) out.push(dim(`  ${notes.join(". ")}.`));
  return [...out, ""].join("\n");
}

export function renderPlan(r, { left, perRun, measured, limits, tasks }) {
  const cells = r.models.old ? 4 : 2, out = ["", `Plan: ${r.planned} runs. ${count(tasks)}, ${r.models.old ? `${r.models.old} and ${r.models.new}` : r.models.new}, with and without ${r.rules}, ${r.planned / tasks / cells} per case.`];
  out.push(`${left} to go, about ${usd(left * perRun)}: ${usd(perRun)} each ${measured ? "so far" : "in our launch study, and yours can be very different"}. One run stops at ${usd(limits.usd)}.`);
  if (r.models.old) out.push(`To pay half, delete "old" from "models": you learn if the rules help ${r.models.new}, not if they decayed.`);
  if (tasks < MIN_TASKS) out.push(`There are fewer than ${MIN_TASKS} tasks, so this plan cannot give a verdict.`);
  out.push("", "It sends the code of these tasks to the Claude API, with your key. To run it:", `  harnessrot decay --max-budget ${Math.max(5, Math.ceil(limits.usd))}`, "");
  return out.join("\n");
}
