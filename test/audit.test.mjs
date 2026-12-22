// Every log here is made up. Never add a real one: session logs hold private code and prompts.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseListing, scanTranscript } from "../adapters/claude-code/scan.js";
import { audit, tokens } from "../core/audit.js";
import { ratesFor } from "../core/pricing.js";

const root = mkdtempSync(path.join(tmpdir(), "harnessrot-test-"));
after(() => rmSync(root, { recursive: true, force: true }));
const DAY = 86_400_000, NOW = Date.now(), OLD = "claude-opus-5-5", NEW = "claude-opus-5-6";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const iso = (ago) => new Date(NOW - ago * DAY).toISOString();
const reply = (id, ago, usage, more = {}) => ({ type: "assistant", timestamp: iso(ago), cwd: root, message: { id, model: more.model ?? NEW, usage, content: more.content ?? [] }, ...more.line });
const use = (read, write1h, write5m = 0) => ({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: read, cache_creation_input_tokens: write1h + write5m, cache_creation: { ephemeral_1h_input_tokens: write1h, ephemeral_5m_input_tokens: write5m } });
const rule = (file, ago, content) => ({ type: "attachment", timestamp: iso(ago), attachment: { type: "instructions", files: [{ path: file, type: "Project", content }] } });
const list = (ago, skills) => ({ type: "attachment", timestamp: iso(ago), attachment: { type: "skill_listing", isInitial: true, names: Object.keys(skills), content: Object.entries(skills).map(([n, d]) => `- ${n}${d ? ": " + d : ""}`).join("\n") } });
let n = 0;
const log = (lines, dir = "logs") => { const d = path.join(root, dir); mkdirSync(d, { recursive: true }); const f = path.join(d, `${++n}.jsonl`); writeFileSync(f, lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n")); return f; };
const run = async (...logs) => audit(await Promise.all(logs.map((l) => scanTranscript(log(l), NOW - 30 * DAY))));

test("a message written on several lines is counted once, with its last usage", async () => {
  const r = await run([reply("a", 1, { ...use(0, 1000), output_tokens: 1 }), reply("a", 1, { ...use(0, 1000), output_tokens: 500 })]);
  assert.equal(r.requests, 1);
  near(r.usd, (1000 * 8 + 500 * 20) / 1e6);
});
test("messages copied to a forked session are counted once", async () => {
  const m = reply("a", 1, use(0, 1000));
  assert.equal((await run([m], [m, reply("b", 1, use(1000, 10))])).requests, 2);
});
test("5-minute and 1-hour cache writes have their own price", async () => near((await run([reply("a", 1, use(0, 1000, 1000))])).usd, (1000 * 8 + 1000 * 5) / 1e6));
test("fast mode, US inference, long Haiku prompts and unknown models", () => {
  const u = { input: 1, output: 0, write5m: 0, write1h: 0, read: 0 };
  near(ratesFor(NEW, { ...u, fast: true }).input, 8 / 1e6);
  near(ratesFor(NEW, { ...u, us: true }).input, 4.4 / 1e6);
  near(ratesFor("claude-haiku-5-5", u).input, 0.1 / 1e6);
  near(ratesFor("claude-haiku-5-5", { ...u, read: 100_000 }).input, 0.5 / 1e6);
  near(ratesFor("claude-haiku-4-5-20251001", u).input, 1 / 1e6);
  assert.equal(ratesFor("another-model", u), null);
});
test("a rule pays a cache write first, then reads, then a write again when the cache is lost", async () => {
  const text = "x".repeat(4000), t = tokens(4000);
  const r = await run([rule("/p/CLAUDE.md", 1, text), reply("a", 1, use(0, 10_000)), reply("b", 1, use(10_000, 500)), reply("c", 1, use(0, 11_000))]);
  assert.equal(r.rules[0].requests, 3);
  near(r.rules[0].usd, t * (8 + 0.2 + 8) / 1e6);
});
test("after a compaction the shorter prompt is a new start, not a lost cache each time", async () => {
  const r = await run([rule("/p/CLAUDE.md", 1, "x".repeat(4000)), reply("a", 1, use(0, 50_000)), reply("b", 1, use(0, 9000)), reply("c", 1, use(9000, 100))]);
  near(r.rules[0].usd, tokens(4000) * (8 + 8 + 0.2) / 1e6);
});
test("a rule does not pay for requests made before it was loaded", async () => {
  assert.equal((await run([reply("a", 1, use(0, 5000)), rule("/p/CLAUDE.md", 1, "abc"), reply("b", 1, use(5000, 100))])).rules[0].requests, 1);
});
test("requests and skill calls from before the window do not count", async () => {
  const call = (id, ago, skill) => reply(id, ago, use(0, 100), { content: [{ type: "tool_use", name: "Skill", input: { skill } }] });
  const r = await run([list(1, { old: "d", recent: "d" }), call("a", 40, "old"), call("b", 1, "recent")]);
  assert.equal(r.requests, 1);
  assert.deepEqual(r.skills.unused.map((s) => s.name), ["old"]);
});
test("a skill counts as used by a tool call, by a command and by its short name", async () => {
  const r = await run([list(1, { "p:one": "d", two: "d", "p:three": "", four: "" }), reply("a", 1, use(0, 100), { content: [{ type: "tool_use", name: "Skill", input: { skill: "one" } }] }),
    { type: "user", timestamp: iso(1), message: { content: "<command-name>/two</command-name>" } }, reply("b", 1, use(100, 1), { line: { attributionSkill: "p:three" } })]);
  assert.deepEqual(r.skills.unused.map((s) => s.name), ["four"]);
  assert.equal(r.skills.nameOnly, 2);
});
test("skill descriptions can hold line breaks and dashes", () => {
  const m = parseListing("- a: first\n- not a skill\n- ab\n- b: last", ["a", "ab", "b"]);
  assert.deepEqual([...m].map(([k, v]) => [k, v.described]), [["a", true], ["ab", false], ["b", true]]);
});
test("the model change comes from main conversations, not from subagents", async () => {
  const r = await run([reply("a", 9, use(0, 1), { model: OLD }), reply("b", 2, use(0, 1)), reply("c", 1, use(0, 1)), ...["d", "e", "f"].map((id) => reply(id, 1, use(0, 1), { model: "claude-haiku-5-5", line: { isSidechain: true } }))]);
  assert.deepEqual([r.model.current, r.model.previous, r.model.since], [NEW, OLD, NOW - 2 * DAY]);
});
test("broken lines are counted and do not stop the audit", async () => {
  const r = await run(['{"type":"assistant", broken', reply("a", 1, use(0, 1))]);
  assert.deepEqual([r.broken, r.requests], [1, 1]);
});

const cli = (...args) => execFileSync(process.execPath, [path.join(import.meta.dirname, "../bin/harnessrot.js"), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(root, "config") } });
test("the command separates rules by the date of the model, and --redact hides names", () => {
  const before = path.join(root, "secret-client", "CLAUDE.md"), since = path.join(root, "AGENTS.md");
  mkdirSync(path.dirname(before), { recursive: true });
  for (const [f, ago] of [[before, 20], [since, 0]]) { writeFileSync(f, "Be brief."); utimesSync(f, new Date(NOW - ago * DAY), new Date(NOW - ago * DAY)); }
  log([reply("a", 9, use(0, 1), { model: OLD }), rule(before, 2, "Be brief."), rule(since, 2, "Be brief."), list(2, { "secret-plugin:x": "d" }), reply("b", 2, use(0, 5000)), "secret prompt"], "cli/project");
  const dir = path.join(root, "cli"), r = JSON.parse(cli("audit", "--json", "--dir", dir));
  assert.deepEqual(Object.fromEntries(r.rules.map((x) => [path.basename(x.path), x.beforeModel])), { "CLAUDE.md": true, "AGENTS.md": false });
  assert.match(cli("audit", "--dir", dir), /Rules written before claude-opus-5-6: 1/);
  for (const extra of [[], ["--json"]]) assert.doesNotMatch(cli("audit", "--redact", "--dir", dir, ...extra), /secret/);
});
test("no logs, a wrong folder and wrong options", () => {
  mkdirSync(path.join(root, "empty"));
  assert.match(cli("audit", "--dir", path.join(root, "empty")), /No Claude Code sessions/);
  for (const bad of [["audit", "--dir", path.join(root, "nope")], ["audit", "--days", "0"], ["decay"], ["audit", "--nope"]]) assert.throws(() => cli(...bad), (e) => e.status === 1);
});
