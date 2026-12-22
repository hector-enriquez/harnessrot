// node study/run.mjs plan | pilot | screen | full | report   (pilot, screen and full spend money and need --paid --max-budget <usd>)
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadTasks, createWorkspace, grade, exec } from "./lib.mjs";
import { analyze } from "./stats.mjs";
import { runAgent } from "./agent.mjs";

const HERE = import.meta.dirname;
const { values: opt, positionals: [mode = "plan"] } = parseArgs({ allowPositionals: true, options: {
  paid: { type: "boolean" }, "max-budget": { type: "string" }, concurrency: { type: "string", default: "4" }, out: { type: "string" },
} });
if (!["plan", "pilot", "screen", "full", "report"].includes(mode)) fail("unknown mode: " + mode);
const config = JSON.parse(await readFile(path.join(HERE, "config.json"), "utf8"));
const tasks = await loadTasks();
const sha = (s) => createHash("sha256").update(s).digest("hex");
const ARMS = ["naked", ...Object.keys(config.rules)];
const PILOT = ["02-rename-field", "13-build-order", "14-auditor-role"];
const outDir = path.resolve(opt.out ?? path.join(HERE, "results", mode === "report" ? "full" : mode));
const rawFile = path.join(outDir, "runs.jsonl");
const money = (n) => "$" + n.toFixed(2);
function fail(msg) { console.error(msg); process.exit(1); }

/** Same config, tasks, tools and CLI version, or the results cannot be mixed. */
async function fingerprint() {
  const files = ["config.json", "agent.mjs", "lib.mjs"];
  const code = await Promise.all(files.map((f) => readFile(path.join(HERE, f), "utf8")));
  const cli = (await exec("claude", ["--version"])).stdout.trim();
  return { cli, node: process.version, hash: sha(JSON.stringify([code, tasks, cli])) };
}

function plan() {
  // Screening asks one thing: is the task hard enough without any rules? Its runs never enter the results.
  const chosen = mode === "pilot" ? tasks.filter((t) => PILOT.includes(t.id))
    : mode === "screen" ? tasks.filter((t) => !PILOT.includes(t.id)) : tasks;
  const arms = mode === "screen" ? ["naked"] : ARMS;
  const repeats = mode === "pilot" || mode === "screen" ? 1 : config.repeats;
  const runs = [];
  for (const task of chosen) for (const [era, model] of Object.entries(config.models)) for (const arm of arms) for (let r = 0; r < repeats; r++)
    runs.push({ key: [task.id, era, arm, r].join("|"), task: task.id, era, model, arm, repeat: r });
  // Shuffled so that time of day or a slow API does not favor one cell; stable across resumes.
  return runs.sort((a, b) => (sha(config.seed + a.key) < sha(config.seed + b.key) ? -1 : 1));
}

async function loadRuns() {
  const text = await readFile(rawFile, "utf8").catch((e) => { if (e.code === "ENOENT") return ""; throw e; });
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function loadRules() {
  const out = { naked: null };
  for (const [name, r] of Object.entries(config.rules)) {
    const res = await fetch(`https://raw.githubusercontent.com/${r.repo}/${r.commit}/${r.path}`);
    if (!res.ok) fail(`could not download ${name}: ${res.status}`);
    const text = await res.text();
    if (sha(text) !== r.sha256) fail(`${name} does not match its pinned sha256`);
    out[name] = text;
  }
  return out;
}

async function execute() {
  const budget = Number(opt["max-budget"]);
  if (!opt.paid || !(budget > 0)) fail("This spends API credits. Add --paid and --max-budget <usd>.");
  if (!process.env.ANTHROPIC_API_KEY) fail("Set ANTHROPIC_API_KEY. A subscription login is never used.");
  const concurrency = Number(opt.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1) fail("--concurrency must be a positive integer");
  const print = await fingerprint();
  const rules = await loadRules();
  await mkdir(outDir, { recursive: true });
  const previous = await loadRuns();
  if (previous.some((r) => r.hash !== print.hash)) fail(`${outDir} holds runs from a different setup. Use another --out.`);
  const done = new Set(previous.filter((r) => !r.infraError).map((r) => r.key));
  const queue = plan().filter((r) => !done.has(r.key));
  let spent = previous.reduce((s, r) => s + r.usd, 0), inFlight = 0, errorsInRow = 0, stop = "";
  console.log(`${queue.length} runs to go, ${money(spent)} already spent, cap ${money(budget)}`);

  async function one(run) {
    const task = tasks.find((t) => t.id === run.task);
    const workspace = await createWorkspace(task, rules[run.arm]);
    try {
      const a = await runAgent({ workspace, prompt: task.prompt, model: run.model, config, apiKey: process.env.ANTHROPIC_API_KEY });
      const g = await grade(task, workspace);
      const res = a.result;
      const limited = a.timedOut || /^error_max_/.test(res?.subtype ?? "");
      const infraError = !limited && (!res || res.is_error || res.subtype !== "success");
      return { ...run, hash: print.hash, cli: print.cli, at: new Date().toISOString(), infraError, limited,
        passed: g.passed && !limited, hiddenPass: g.hiddenPass, hiddenFail: g.hiddenFail, changed: g.changed, outOfScope: g.outOfScope, lines: g.lines,
        // No cost reported (killed or crashed): assume the whole per-run cap, so the budget is never understated.
        usd: res?.total_cost_usd ?? config.maxUsdPerRun, usdKnown: res?.total_cost_usd !== undefined,
        turns: res?.num_turns ?? null, durationMs: a.durationMs, modelUsage: res?.modelUsage ?? null,
        subtype: a.timedOut ? "timeout" : res?.subtype ?? "no_result",
        error: infraError ? String(res?.result ?? a.stderr).slice(0, 300) : undefined };
    } finally { await rm(workspace, { recursive: true, force: true }); }
  }
  async function worker() {
    while (!stop && queue.length) {
      // Reserve the per-run cap for everything in flight before starting another run.
      if (spent + (inFlight + 1) * config.maxUsdPerRun > budget) { stop ||= "budget reached"; return; }
      const run = queue.shift(); inFlight++;
      try {
        const r = await one(run);
        await appendFile(rawFile, JSON.stringify(r) + "\n");
        spent += r.usd;
        errorsInRow = r.infraError ? errorsInRow + 1 : 0;
        if (errorsInRow >= 3) stop = "three errors in a row: " + r.error;
        console.log(`${r.infraError ? "ERR " : r.passed ? "pass" : "fail"} ${run.key}  ${money(r.usd)}  total ${money(spent)}`);
      } catch (e) { stop = "runner error: " + e.message; } finally { inFlight--; }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (stop) { console.log("Stopped: " + stop); process.exitCode = 2; }
}

async function screenReport() {
  const runs = (await loadRuns()).filter((r) => !r.infraError);
  if (!runs.length) fail("no runs in " + rawFile);
  const rows = tasks.map((t) => {
    const get = (era) => runs.find((r) => r.task === t.id && r.era === era);
    const [o, n] = [get("old"), get("new")];
    if (!o && !n) return null;
    const show = (r) => (!r ? "missing" : r.passed ? "pass" : r.limited ? "limit" : `fail ${r.hiddenPass}/${r.hiddenPass + r.hiddenFail}`);
    return { task: t.id, old: show(o), new: show(n), oldLines: o?.lines?.added, newLines: n?.lines?.added,
      decision: !o || !n ? "incomplete" : o.passed && n.passed ? "replace" : "keep" };
  }).filter(Boolean);
  console.table(rows);
  const count = (d) => rows.filter((r) => r.decision === d).length;
  console.log(`${runs.length} runs, ${money(runs.reduce((s, r) => s + r.usd, 0))}. Keep ${count("keep")}, replace ${count("replace")}, incomplete ${count("incomplete")}`);
  await writeFile(path.join(outDir, "report.json"), JSON.stringify({ config, hash: runs[0].hash, cli: runs[0].cli, tasks: rows }, null, 2) + "\n");
}

async function report() {
  const runs = (await loadRuns()).filter((r) => !r.infraError);
  if (!runs.length) fail("no runs in " + rawFile);
  const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length;
  const cells = [...new Set(runs.map((r) => r.era + "|" + r.arm))].sort().map((k) => {
    const l = runs.filter((r) => r.era + "|" + r.arm === k);
    return { cell: k, runs: l.length, pass: avg(l, (r) => +r.passed), usd: avg(l, (r) => r.usd), turns: avg(l, (r) => r.turns ?? 0), outOfScope: avg(l, (r) => +(r.outOfScope.length > 0)),
      ...(l.every((r) => r.lines) ? { linesAdded: avg(l, (r) => r.lines.added) } : {}) };
  });
  console.table(cells);
  const total = runs.reduce((s, r) => s + r.usd, 0), fullRuns = tasks.length * 2 * ARMS.length * config.repeats;
  console.log(`${runs.length} runs, ${money(total)}. Projected full study: ${fullRuns} runs, about ${money((total / runs.length) * fullRuns)}`);
  const perRun = runs.map((r) => ({ key: r.key, passed: r.passed, usd: r.usd, turns: r.turns, subtype: r.subtype, lines: r.lines, changed: r.changed, outOfScope: r.outOfScope, modelUsage: r.modelUsage }));
  const results = {};
  for (const arm of ARMS.slice(1)) {
    const complete = [];
    for (const t of tasks) {
      const get = (era, a) => runs.filter((r) => r.task === t.id && r.era === era && r.arm === a);
      const four = ["old", "new"].map((e) => [get(e, "naked"), get(e, arm)]);
      if (four.flat().some((l) => l.length < config.repeats)) continue;
      const c = (l) => ({ pass: avg(l, (r) => +r.passed), usd: avg(l, (r) => r.usd) });
      complete.push({ old: { naked: c(four[0][0]), rules: c(four[0][1]) }, new: { naked: c(four[1][0]), rules: c(four[1][1]) } });
    }
    if (complete.length) results[arm] = analyze(complete, config.margin, config.seed);
    else console.log(`${arm}: no task has all four cells complete yet, so no verdict`);
  }
  console.log(JSON.stringify(results, null, 2));
  await writeFile(path.join(outDir, "report.json"), JSON.stringify({ config, hash: runs[0].hash, cli: runs[0].cli, cells, results, runs: perRun }, null, 2) + "\n");
}

if (mode === "plan") {
  const n = plan().length;
  console.log(`${tasks.length} tasks x 2 models x ${ARMS.length} arms (${ARMS.join(", ")}) x ${config.repeats} repeats = ${n} runs`);
  console.log(`Per-run cap ${money(config.maxUsdPerRun)}. Pilot: ${PILOT.length * 2 * ARMS.length} runs. Screen: ${(tasks.length - PILOT.length) * 2} runs.`);
} else if (mode === "report") await report();
else { await execute(); await (mode === "screen" ? screenReport() : report()); }
