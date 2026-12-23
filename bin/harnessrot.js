#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { defaultDir, findTranscripts, scanAll } from "../adapters/claude-code/index.js";
import { lastEdited, skillSource } from "../adapters/claude-code/disk.js";
import { audit } from "../core/audit.js";
import { redact, render } from "../core/render.js";

const HELP = `harnessrot: find the agent rules that your new model outgrew

  harnessrot audit         rules older than your model, and skills you never use (free)
  harnessrot decay init    find tasks in this repository's history (free)
  harnessrot decay         the plan, its cost and the results so far (free)
  harnessrot decay --max-budget <usd>
                           test if a rule file still helps. Needs ANTHROPIC_API_KEY and spends money

audit reads your Claude Code logs on this computer. It sends nothing and changes nothing.
  --days <n>        how far back to look (default 30)
  --redact          hide file, skill and plugin names, to share the result
  --dir <path>      session logs (default ~/.claude/projects)

decay init writes harnessrot.json
  --rules <file>    the rule file to test (default CLAUDE.md or AGENTS.md)
  --test <command>  how to run test files, for example "npx vitest run {files}"
  --setup <command> how to install dependencies, for example "npm ci"
  --tasks <n>       how many tasks to look for (default 10, the minimum for a verdict)

  --json            everything, for scripts`;
const fail = (msg) => { console.error(msg); process.exit(1); };

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { days: { type: "string", default: "30" }, dir: { type: "string" }, json: { type: "boolean" }, redact: { type: "boolean" }, "max-budget": { type: "string" }, rules: { type: "string" }, test: { type: "string" }, setup: { type: "string" }, tasks: { type: "string" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } });
} catch (e) { fail(e.message + "\n\n" + HELP); }
const { values: opt, positionals: [command, ...extra] } = args;
if (opt.version) { console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version); process.exit(); }
if (opt.help || !command) { console.log(HELP); process.exit(); }
if (command === "decay" && (!extra.length || (extra.length === 1 && extra[0] === "init"))) {
  const [{ decay, init }, { Stop }] = await Promise.all([import("../core/decay.js"), import("../core/sandbox.js")]);
  await (extra.length ? init : decay)(opt).catch((e) => fail(e instanceof Stop ? e.message : e.stack));
  process.exit();
}
if (command !== "audit" || extra.length) fail(`Unknown command: ${[command, ...extra].join(" ")}\n\n${HELP}`);
const days = Number(opt.days);
if (!Number.isInteger(days) || days < 1) fail("--days must be a whole number, 1 or more");

const since = Date.now() - days * 86_400_000, dir = opt.dir ?? defaultDir();
const files = await findTranscripts(dir, since).catch((e) => fail(e.code === "ENOENT" ? `No Claude Code logs in ${dir}. Use --dir if they are somewhere else.` : e.message));
const live = process.stderr.isTTY && !opt.json;
const transcripts = await scanAll(files, since, (n, of) => { if (live && n % 25 === 0) process.stderr.write(`\rReading ${n} of ${of} logs`); });
if (live) process.stderr.write("\r\x1b[K");

let result = audit(transcripts);
const cwds = [...new Set(transcripts.flatMap((t) => t.cwds ?? []))];
result.rules = await Promise.all(result.rules.map(async (r) => {
  const edited = await lastEdited(r.path), since = result.model?.previous ? result.model.since : null;
  return { ...r, edited, beforeModel: r.kind !== "AutoMem" && edited !== null && since !== null && edited < since };
}));
const { names, ...skills } = result.skills;
const from = new Map(await Promise.all(names.map(async (n) => [n, await skillSource(n, cwds)])));
const unused = skills.unused.map((s) => ({ ...s, source: from.get(s.name) })), groups = new Map();
for (const n of names) groups.set(from.get(n), (groups.get(from.get(n)) ?? 0) + 1);
result.skills = { ...skills, unused, sources: [...groups].map(([source, listed]) => ({ source, listed, unused: unused.filter((s) => s.source === source).length })).sort((a, b) => b.unused - a.unused) };
if (opt.redact) result = redact(result);
console.log(opt.json ? JSON.stringify({ days, ...result }, null, 2) : render(result, { days, color: process.stdout.isTTY && !process.env.NO_COLOR }));
