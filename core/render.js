import { homedir } from "node:os";
import { pricesFrom } from "./pricing.js";

const usd = (n) => (n >= 100 ? "$" + Math.round(n).toLocaleString("en-US") : n < 0.005 ? "<$0.01" : "$" + n.toFixed(2));
const num = (n) => n.toLocaleString("en-US");
const date = (ms) => new Date(ms).toISOString().slice(0, 10);
const short = (p) => (p.startsWith(homedir() + "/") ? "~" + p.slice(homedir().length) : p);
const fit = (s, n) => (s.length > n ? "..." + s.slice(3 - n) : s.padEnd(n));
const count = (n, one, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;

export function render(r, { days, color = false } = {}) {
  const bold = (s) => (color ? `\x1b[1m${s}\x1b[0m` : s), dim = (s) => (color ? `\x1b[2m${s}\x1b[0m` : s), red = (s) => (color ? `\x1b[31m${s}\x1b[0m` : s);
  const out = ["", bold("harnessrot audit") + dim(`  last ${days} days, read on this computer, nothing sent`), ""];
  if (!r.requests) return [...out, `No Claude Code sessions found in the last ${days} days.`, ""].join("\n");

  const m = r.model;
  out.push(`${count(r.contexts, "session or subagent", "sessions and subagents")}, ${count(r.requests, "request")}, ${usd(r.usd)} at API list prices`);
  if (m?.previous) out.push(`Your model: ${bold(m.current)} since ${date(m.since)}, before that ${m.previous}`);
  else if (m) out.push(`Your model: ${bold(m.current)}, with no change in these ${days} days`);

  const mine = r.rules.filter((x) => x.kind !== "AutoMem"), memory = r.rules.filter((x) => x.kind === "AutoMem");
  const old = mine.filter((x) => x.beforeModel), rest = mine.filter((x) => !x.beforeModel);
  const line = (x) => `  ${fit(short(x.path), 58)} ${num(x.tokens).padStart(7)} ${usd(x.usd).padStart(8)}  ${x.edited ? date(x.edited) : "not on disk"}`;
  const table = (list, max) => {
    out.push(dim(`  ${"file".padEnd(58)} ${"tokens".padStart(7)} ${"cost".padStart(8)}  last edit`), ...list.slice(0, max).map(line));
    if (list.length > max) out.push(dim(`  and ${list.length - max} more, see --json`));
  };
  if (m?.previous) {
    out.push("", bold(`Rules written before ${m.current}: ${old.length}`));
    if (old.length) { out.push(dim("  Written for another model, most expensive first. They may still help: test before you delete."), ""); table(old, 10); } else out.push("  None. Every rule file was edited after you changed models.");
  }
  if (rest.length) { out.push("", bold(m?.previous ? "Rules edited since then, or gone" : "Rule files loaded")); table(rest, 5); }
  if (!mine.length) out.push("", "No rule files were loaded in these sessions.");
  if (memory.length) out.push("", dim(`Memory written by the agent: ${count(memory.length, "file")}, ${usd(memory.reduce((s, x) => s + x.usd, 0))}`));

  const s = r.skills;
  if (s.listed) {
    out.push("", bold(`Skills never used in ${days} days: ${red(String(s.unused.length))} of ${s.listed}`));
    out.push(`  Their names and descriptions take ${num(s.unusedTokens)} tokens in each session: ${usd(s.unusedUsd)}`);
    if (s.nameOnly) out.push(`  ${s.nameOnly} of ${s.listed} skills reach the agent as a name with no description`);
    out.push("");
    for (const g of s.sources.slice(0, 10)) if (g.unused) out.push(`  ${fit(g.source, 40)} ${`${g.unused} of ${g.listed} unused`.padStart(18)}`);
    if (s.sources.length > 10) out.push(dim(`  and ${s.sources.length - 10} more, see --json`));
  }

  out.push("", dim("How to read this"),
    dim(`  Costs are estimates, with list prices of ${pricesFrom} and your real cache use. A subscription does not bill them.`),
    dim("  Tokens are estimated from the length of the text."),
    dim("  A cost is not a verdict. This cannot tell if a rule helps: only a test with and without it can."));
  const gaps = [];
  if (r.withRules < r.contexts) gaps.push(`${num(r.contexts - r.withRules)} of ${num(r.contexts)} sessions and subagents recorded no rule files`);
  if (r.unpriced) gaps.push(`${count(r.unpriced, "request")} used a model without a known price`);
  if (r.failed) gaps.push(`${count(r.failed, "log")} could not be read`);
  if (r.broken) gaps.push(`${count(r.broken, "broken line")} skipped`);
  if (gaps.length) out.push(dim("  Gaps: " + gaps.join("; ") + "."));
  return [...out, ""].join("\n");
}

/** Replaces every path and every name of a skill or plugin, so the result can be shared. */
export function redact(r) {
  const n = {}, plugins = new Map();
  const file = (p) => { const base = p.split("/").at(-1), k = /^(CLAUDE|CLAUDE\.local|AGENTS|MEMORY)\.md$/.test(base) ? base : "rule file"; n[k] = (n[k] ?? 0) + 1; return `${k} ${n[k]}`; };
  const source = (s) => (s.startsWith("plugin ") ? plugins.get(s) ?? plugins.set(s, `plugin ${plugins.size + 1}`).get(s) : s);
  return { ...r, rules: r.rules.map((x) => ({ ...x, path: file(x.path) })),
    skills: { ...r.skills, sources: r.skills.sources.map((g) => ({ ...g, source: source(g.source) })), unused: r.skills.unused.map((s, i) => ({ ...s, name: `skill ${i + 1}`, source: source(s.source) })) } };
}
