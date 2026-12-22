// A second opinion on fairness from a model of another family. It sees the issue and the tests, never the fix or our decision.
// node study/blind-review.mjs --model <id>            shows the size, spends nothing
// node study/blind-review.mjs --model <id> --paid     sends it; needs OPENAI_API_KEY
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: opt } = parseArgs({ options: { model: { type: "string" }, paid: { type: "boolean" }, "base-url": { type: "string", default: "https://api.openai.com" } } });
const dir = path.join(import.meta.dirname, "results"), key = process.env.OPENAI_API_KEY;
const items = JSON.parse(await readFile(path.join(dir, "blind-packet.json"), "utf8"));
const RULES = `You check whether a coding task is fair. An engineer gets the issue below and the repository, and never sees the tests. Their fix is graded with the tests.
The task is UNFAIR if a correct and reasonable fix for the issue could still fail, because a test needs a name, an exact message, a format or a behavior that the issue does not state and that ordinary code reading would not suggest. Otherwise it is FAIR.
Judge only the tests listed as failing before the fix; the others already pass. Do not judge whether the issue or the fix is good.
Reply with one JSON object: {"verdict":"FAIR"|"UNFAIR","confidence":0-100,"reason":"one sentence naming the exact requirement"}`;
const prompt = (t) => `<issue>\n${t.issue}\n</issue>\n\n<tests>\n${t.tests}\n</tests>\n\n<failing_before_the_fix>\n${t.failing.join("\n")}\n</failing_before_the_fix>`;
const tokens = Math.round(items.reduce((s, t) => s + prompt(t).length + RULES.length, 0) / 3.5);
console.log(`${items.length} tasks, about ${tokens} input tokens. Output is capped at 4000 tokens per task, reasoning included.`);
if (!opt.paid) process.exit();
if (!opt.model || !key) { console.error("Needs --model and OPENAI_API_KEY."); process.exit(1); }

const queue = [...items], out = []; let stop = "";
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let t; !stop && (t = queue.shift()); ) {
    const res = await fetch(opt["base-url"] + "/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: opt.model, max_completion_tokens: 4000, response_format: { type: "json_object" }, messages: [{ role: "system", content: RULES }, { role: "user", content: prompt(t) }] }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { stop = `${res.status}: ${body.error?.message ?? "no message"}`; return; }
    let v = {}; try { v = JSON.parse(body.choices[0].message.content); } catch {}
    out.push({ id: t.id, kept: t.kept, verdict: ["FAIR", "UNFAIR"].includes(v.verdict) ? v.verdict : "NO_ANSWER", confidence: v.confidence, reason: v.reason, usage: body.usage });
  }
}));
out.sort((a, b) => b.kept - a.kept || a.id.localeCompare(b.id));
for (const r of out) console.log(`${r.kept ? "kept   " : "dropped"} ${r.verdict.padEnd(9)} ${String(r.confidence ?? "").padStart(3)}  ${r.id}  ${r.reason ?? ""}`);
const answered = out.filter((r) => r.verdict !== "NO_ANSWER"), agree = answered.filter((r) => r.kept === (r.verdict === "FAIR")).length;
const sum = (k) => out.reduce((s, r) => s + (r.usage?.[k] ?? 0), 0);
console.log(`Agreement with our decisions: ${agree}/${answered.length}. Tokens: ${sum("prompt_tokens")} in, ${sum("completion_tokens")} out.`);
await writeFile(path.join(dir, "blind-review.json"), JSON.stringify({ model: opt.model, at: new Date().toISOString(), agree, answered: answered.length, results: out }, null, 2) + "\n");
if (stop) { console.error("Stopped: " + stop); process.exitCode = 2; }
