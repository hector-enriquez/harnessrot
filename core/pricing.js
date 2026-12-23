import { readFileSync } from "node:fs";

const table = JSON.parse(readFileSync(new URL("../pricing/anthropic.json", import.meta.url), "utf8"));
export const pricesFrom = table.retrieved;

/** Prices per token for one request, or null for a model that is not in the table. */
export function ratesFor(model, usage) {
  const base = table.models[model.replace(/-\d{8}$/, "")];
  if (!base) return null;
  const prompt = usage.input + usage.write5m + usage.write1h + usage.read;
  const p = base.over_100k && prompt > 100_000 ? base.over_100k : base;
  const k = (usage.fast ? table.fast_multiplier : 1) * (usage.us ? table.us_multiplier : 1) / 1e6;
  return { input: p.input * k, output: p.output * k, write5m: p.cache_write_5m * k, write1h: p.cache_write_1h * k, read: p.cache_read * k };
}

export const costOf = (usage, rates) => ["input", "output", "write5m", "write1h", "read"].reduce((s, k) => s + usage[k] * rates[k], 0);
