// Reads Claude Code session logs. Keeps names, sizes and token counts; never the text of a conversation.
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";

const WANTED = ['"type":"assistant"', '"type":"instructions"', '"type":"nested_memory"', '"type":"skill_listing"', '"type":"invoked_skills"', "<command-name>"];

/** Size of each skill's entry in the list that the agent reads, and whether it has a description. */
export function parseListing(content, names) {
  const out = new Map(), starts = [];
  let from = 0;
  for (const name of names) { // the list keeps the order of `names`, and descriptions can hold line breaks
    const at = content.startsWith(`- ${name}`, from) ? from : content.indexOf(`\n- ${name}`, from);
    if (at >= 0) { starts.push([name, at]); from = at + 1; }
  }
  starts.forEach(([name, at], i) => {
    const entry = content.slice(at, starts[i + 1]?.[1] ?? content.length).trim();
    out.set(name, { chars: entry.length + 1, described: entry.length > `- ${name}`.length + 2 });
  });
  return out;
}

/**
 * One transcript is one context: a session, or one subagent.
 * Events keep their order, because a rule file only costs from the request after it was loaded.
 */
export async function scanTranscript(file, since) {
  const events = [], used = new Set(), cwds = new Set(), requests = new Map();
  let broken = 0;
  for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
    if (!WANTED.some((w) => line.includes(w))) continue;
    let d; try { d = JSON.parse(line); } catch { broken++; continue; }
    const at = Date.parse(d.timestamp), use = (name) => { if (at >= since) used.add(name); };
    if (d.type === "assistant") {
      if (d.cwd) cwds.add(d.cwd);
      if (d.attributionSkill) use(d.attributionSkill);
      for (const c of Array.isArray(d.message?.content) ? d.message.content : []) if (c.type === "tool_use" && c.name === "Skill" && c.input?.skill) use(c.input.skill);
      const u = d.message?.usage, id = d.message?.id;
      if (!u || !id || d.message.model === "<synthetic>") continue;
      const total = u.cache_creation_input_tokens ?? 0, write1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
      const usage = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, write1h, write5m: Math.max(total - write1h, 0), read: u.cache_read_input_tokens ?? 0, fast: u.speed === "fast", us: u.inference_geo === "us" };
      // One message is written on several lines. The last one has the final output count.
      if (requests.has(id)) { requests.get(id).usage = usage; continue; }
      const request = { type: "request", id, at, model: d.message.model, main: !d.isSidechain, usage, counts: at >= since };
      requests.set(id, request); events.push(request);
    } else if (d.type === "attachment") {
      const a = d.attachment ?? {};
      const rule = (path, kind, content, onDemand) => events.push({ type: "rule", at, path, kind, onDemand, chars: content.length, hash: createHash("sha256").update(content).digest("hex").slice(0, 16) });
      if (a.type === "instructions") for (const f of a.files ?? []) if (typeof f.content === "string") rule(f.path, f.type, f.content, false);
      if (a.type === "nested_memory" && typeof a.content?.content === "string") rule(a.path, a.content.type, a.content.content, true);
      if (a.type === "skill_listing" && Array.isArray(a.names)) events.push({ type: "skills", at, initial: !!a.isInitial, skills: [...parseListing(a.content ?? "", a.names)] });
      if (a.type === "invoked_skills") for (const s of a.skills ?? []) if (s.name) use(s.name);
    } else if (d.type === "user") {
      const c = d.message?.content, text = typeof c === "string" ? c : (Array.isArray(c) ? c : []).filter((x) => x.type === "text").map((x) => x.text).join("\n");
      for (const m of text.matchAll(/<command-name>\/?([\w:.-]+)<\/command-name>/g)) use(m[1]);
    }
  }
  return { file, events, used: [...used], cwds: [...cwds], broken };
}
