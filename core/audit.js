import { costOf, ratesFor } from "./pricing.js";

/**
 * Claude 4.7 and later produce about 30% more tokens than the usual 4 characters per token.
 * https://platform.claude.com/docs/en/about-claude/pricing
 */
export const tokens = (chars) => Math.round(chars * 1.3 / 4);
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const outOfWorktree = (p) => p.replace(/\/\.claude\/worktrees\/[^/]+/, "");
const last = (name) => name.split(":").at(-1);

/** The model of your main conversations on the last active day, and the first time it was seen. */
export function modelChange(requests) {
  const main = requests.filter((r) => r.main);
  if (!main.length) return null;
  const top = (list) => {
    const n = new Map();
    for (const r of list) n.set(r.model, (n.get(r.model) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  const lastDay = day(main.reduce((m, r) => Math.max(m, r.at), 0));
  const current = top(main.filter((r) => day(r.at) === lastDay));
  const since = main.reduce((m, r) => (r.model === current ? Math.min(m, r.at) : m), Infinity);
  return { current, since, previous: top(main.filter((r) => r.at < since)) };
}

/**
 * What the always-loaded text cost. It sits near the start of the prompt, so the first request writes it
 * to the cache, and later ones read it for as long as the cache still covers that first prompt.
 */
export function audit(transcripts) {
  const seen = new Set(), requests = [], rules = new Map(), skills = new Map(), used = new Set();
  const listing = { usd: 0, contexts: 0, latest: null };
  let usd = 0, unpriced = 0, contexts = 0, withRules = 0;

  for (const t of transcripts) {
    if (t.error) continue;
    for (const s of t.used) used.add(s);
    const active = new Map(), listed = new Map();
    let start = 0, counted = false, hadRules = false, hadList = false;
    for (const e of t.events) {
      if (e.type === "rule") { active.set(outOfWorktree(e.path), { ...e, fresh: true }); continue; }
      if (e.type === "skills") {
        if (e.initial) listed.clear();
        for (const [name, s] of e.skills) listed.set(name, { ...s, fresh: true });
        if (e.initial && e.at > (listing.latest?.at ?? 0)) listing.latest = e;
        continue;
      }
      const u = e.usage, fresh = u.input + u.write5m + u.write1h, prompt = fresh + u.read;
      // A smaller prompt than the first one means that the conversation was compacted.
      const covered = start > 0 && prompt >= start && u.read >= start * 0.9;
      if (!start || prompt < start) start = prompt;
      // A forked or resumed session repeats old messages in a new file.
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      if (!e.counts) continue;
      counted = true; requests.push(e);
      const rates = ratesFor(e.model, u);
      if (!rates) { unpriced++; continue; }
      usd += costOf(u, rates);
      const freshRate = fresh ? (u.input * rates.input + u.write5m * rates.write5m + u.write1h * rates.write1h) / fresh : rates.read;
      const price = (x) => {
        const rate = covered && !x.fresh ? rates.read : freshRate;
        x.fresh = false;
        return tokens(x.chars) * rate;
      };
      for (const [path, r] of active) {
        hadRules = true;
        if (!rules.has(path)) rules.set(path, { path, kind: r.kind, onDemand: true, at: 0, requests: 0, usd: 0, contexts: new Set(), firstSeen: new Map() });
        const k = rules.get(path);
        k.requests++; k.usd += price(r); k.contexts.add(t.file); k.onDemand &&= r.onDemand;
        if (r.at >= k.at) Object.assign(k, { at: r.at, chars: r.chars, hash: r.hash });
        k.firstSeen.set(r.hash, Math.min(k.firstSeen.get(r.hash) ?? Infinity, r.at));
      }
      for (const [name, s] of listed) {
        hadList = true;
        const cost = price(s);
        skills.set(name, (skills.get(name) ?? 0) + cost); listing.usd += cost;
      }
    }
    contexts += counted; withRules += hadRules; listing.contexts += hadList;
  }

  // A short name can belong to several skills. Counting all of them as used avoids a false "never used".
  const short = new Set([...used].map(last));
  const now = (listing.latest?.skills ?? []).map(([name, s]) => ({ name, ...s, used: used.has(name) || short.has(last(name)), usd: skills.get(name) ?? 0 }));
  const unused = now.filter((s) => !s.used).sort((a, b) => b.chars - a.chars);
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  return {
    from: requests.reduce((m, r) => Math.min(m, r.at), Infinity), to: requests.reduce((m, r) => Math.max(m, r.at), 0),
    requests: requests.length, contexts, withRules, usd, unpriced, model: modelChange(requests),
    rules: [...rules.values()].map((r) => ({ path: r.path, kind: r.kind, onDemand: r.onDemand, tokens: tokens(r.chars), contexts: r.contexts.size, requests: r.requests, usd: r.usd, unchangedSince: r.firstSeen.get(r.hash) }))
      .sort((a, b) => b.usd - a.usd),
    skills: {
      listed: now.length, contexts: listing.contexts, tokens: tokens(sum(now, (s) => s.chars)), usd: listing.usd, nameOnly: now.filter((s) => !s.described).length,
      names: now.map((s) => s.name),
      unused: unused.map((s) => ({ name: s.name, tokens: tokens(s.chars), usd: s.usd })), unusedTokens: tokens(sum(unused, (s) => s.chars)), unusedUsd: sum(unused, (s) => s.usd),
    },
    broken: sum(transcripts, (t) => t.broken ?? 0), failed: transcripts.filter((t) => t.error).length,
  };
}
