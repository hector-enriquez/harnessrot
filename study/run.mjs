// node study/run.mjs plan | pilot | full | report   (pilot and full spend money and need --paid --max-budget <usd>)
// The second round uses --config study/round-2/config.json, and its report is study/round-2/report.mjs.
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { CLAUDE, cacheOf, createWorkspace, dropWorkspace, exec, exists, grade, loadTasks, promptFor, sha } from "./lib.mjs";
import { affordable, analyze, cell } from "./stats.mjs";
import { runAgent } from "./agent.mjs";
import { CAPS, statusOf } from "./status.mjs";
import { lostConnection, watchNetwork } from "./network.mjs";
import { patchName, patchOf } from "./patch.mjs";

const HERE = import.meta.dirname;
const { values: opt, positionals: [mode = "plan"] } = parseArgs({ allowPositionals: true, options: {
  paid: { type: "boolean" }, "max-budget": { type: "string" }, concurrency: { type: "string", default: "4" }, out: { type: "string" }, balance: { type: "string" }, config: { type: "string" },
} });
if (!["plan", "pilot", "full", "report"].includes(mode)) fail("unknown mode: " + mode);
const configFile = path.resolve(opt.config ?? path.join(HERE, "config.json"));
const config = JSON.parse(await readFile(configFile, "utf8"));
if (config.name && !["plan", "full"].includes(mode)) fail(`${config.name} only has plan and full here. For the result: node study/${config.name}/report.mjs`);
/** Test only: a local server that stands in for the model. Its runs never mix with real ones. */
const fake = process.env.STUDY_FAKE_API;
const tasks = await loadTasks();
const design = config.designs[config.design];
const outDir = path.resolve(opt.out ?? path.join(HERE, "results", (config.name ?? (mode === "pilot" ? "pilot-prs" : "full-prs")) + (fake ? "-fake" : "")));
const isPilot = path.basename(outDir).startsWith("pilot");
const rawFile = path.join(outDir, "runs.jsonl");
/** Earlier setups whose runs still count, because what changed cannot reach the agent or the grade. See History, item 14. */
const SAME_SETUP = ["2770c1f61271678c5646ef479e337caf5139da103a40deb82213ec5e45716a8f"];
const inStudy = (r) => tasks.some((t) => t.id === r.task);
const money = (n) => "$" + n.toFixed(2);
function fail(msg) { console.error(msg); process.exit(1); }

/** Same config, tasks, tools and CLI version, or the results cannot be mixed. */
async function fingerprint() {
  const files = [configFile, ...["agent.mjs", "lib.mjs", "status.mjs", ...(config.saveCode ? ["patch.mjs"] : [])].map((f) => path.join(HERE, f))];
  const code = await Promise.all(files.map((f) => readFile(f, "utf8")));
  const cli = (await exec(CLAUDE, ["--version"])).stdout.trim();
  if (!cli.startsWith(config.claudeCode + " ")) fail(`needs Claude Code ${config.claudeCode}, found "${cli}". Run node study/prepare.mjs.`);
  return { cli, node: process.version, hash: sha(JSON.stringify([code, tasks, cli])) };
}

function plan(which = mode) {
  const pilot = which === "pilot";
  const chosen = pilot ? config.pilot.map((id) => tasks.find((t) => t.id === id) ?? fail("unknown pilot task: " + id)) : tasks;
  const arms = ["naked", ...(pilot ? Object.keys(config.rules) : design.rules)];
  const runs = [];
  for (const task of chosen) for (const [era, model] of Object.entries(config.models)) for (const arm of arms) for (let r = 0; r < (pilot ? 1 : design.repeats); r++)
    runs.push({ key: [task.id, era, arm, r].join("|"), task: task.id, era, model, arm, repeat: r });
  // Shuffled so that time of day or a slow API does not favor one cell; stable across resumes.
  // With byRepeat, one whole repeat ends before the next starts, so a budget that runs out leaves complete ones.
  return runs.sort((a, b) => (config.byRepeat && a.repeat - b.repeat) || (sha(config.seed + a.key) < sha(config.seed + b.key) ? -1 : 1));
}

async function loadRuns(file = rawFile) {
  const text = await readFile(file, "utf8").catch((e) => { if (e.code === "ENOENT") return ""; throw e; });
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function loadRules() {
  const out = { naked: null };
  for (const [name, r] of Object.entries(config.rules)) {
    if (r.text) {
      if (!out[r.quoteFrom]?.includes(r.text)) fail(`${name} is not a literal quote from ${r.quoteFrom}`);
      out[name] = r.text + "\n";
      continue;
    }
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
  if (!fake && !process.env.ANTHROPIC_API_KEY) fail("Set ANTHROPIC_API_KEY. A subscription login is never used.");
  const concurrency = Number(opt.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1) fail("--concurrency must be a positive integer");
  for (const id of new Set(plan().map((r) => r.task))) {
    if (!(await exists(path.join(cacheOf({ id }), "ready.json")))) fail(`${id} is not prepared. Run node study/prepare.mjs first.`);
  }
  const print = await fingerprint();
  const rules = await loadRules();
  await mkdir(path.join(outDir, config.saveCode ? "code" : ""), { recursive: true });
  const previous = await loadRuns();
  if (previous.some((r) => r.hash !== print.hash && !SAME_SETUP.includes(r.hash))) fail(`${outDir} holds runs from a different setup. Use another --out.`);
  const done = new Set(previous.filter((r) => !r.infraError).map((r) => r.key));
  const queue = plan().filter((r) => !done.has(r.key));
  let spent = previous.reduce((s, r) => s + r.usd, 0), inFlight = 0, errorsInRow = 0, stop = "";
  console.log(`${queue.length} runs to go, ${money(spent)} already spent, cap ${money(budget)}`);

  const network = watchNetwork();
  async function one(run) {
    const startedAt = Date.now();
    const task = tasks.find((t) => t.id === run.task);
    const workspace = await createWorkspace(task, rules[run.arm]);
    try {
      const a = await runAgent({ workspace, prompt: await promptFor(task), model: run.model, config, ...(fake ? { apiKey: "fake", baseUrl: fake } : { apiKey: process.env.ANTHROPIC_API_KEY }) });
      const g = await grade(task, workspace);
      const res = a.result;
      if (config.saveCode) await writeFile(path.join(outDir, "code", patchName(run.key)), await patchOf(task, workspace));
      // The tests can pass even when a limit cut the run, so both facts are kept.
      const ended = statusOf(a, g.testsPass), downMs = network.downBetween(startedAt, startedAt + a.durationMs);
      const lost = lostConnection(ended, String(res?.result ?? a.stderr), downMs), status = lost ? "infra_error" : ended, infraError = status === "infra_error";
      return { ...run, hash: print.hash, cli: print.cli, at: new Date().toISOString(), status, passed: status === "pass", testsPass: g.testsPass, infraError,
        lines: g.lines, changed: g.changed, outOfScope: g.outOfScope,
        // No cost reported (killed or crashed): assume the whole per-run cap, so the budget is never understated.
        usd: res?.total_cost_usd ?? config.maxUsdPerRun, usdKnown: res?.total_cost_usd !== undefined,
        turns: res?.num_turns ?? null, durationMs: a.durationMs, offlineMs: downMs, lostConnection: lost || undefined, modelUsage: res?.modelUsage ?? null,
        answer: config.saveCode ? res?.result : undefined, // what the agent said at the end
        testOutput: status === "test_fail" ? g.output.slice(-1500) : undefined,
        error: infraError ? String(res?.result ?? a.stderr).slice(0, 300) : undefined };
    } finally { await dropWorkspace(workspace); }
  }
  async function worker() {
    while (!stop && queue.length) {
      // Reserve the per-run cap for everything in flight before starting another run.
      if (spent + (inFlight + 1) * config.maxUsdPerRun > budget) { stop ||= "budget reached"; return; }
      const run = queue.shift(); inFlight++;
      await network.ready();
      try {
        const r = await one(run);
        await appendFile(rawFile, JSON.stringify(r) + "\n");
        spent += r.usd;
        if (r.lostConnection) queue.push(run); // repeated at the end; an outage is not a broken setup
        else errorsInRow = r.infraError ? errorsInRow + 1 : 0;
        if (errorsInRow >= 3) stop = "three errors in a row: " + r.error;
        console.log(`${r.status.padEnd(11)} ${run.key}  ${money(r.usd)}  ${r.turns ?? "?"} turns  +${r.lines.source.added} lines  total ${money(spent)}`);
      } catch (e) { stop = "runner error: " + e.message; } finally { inFlight--; }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  network.stop();
  if (stop) { console.log("Stopped: " + stop); process.exitCode = 2; }
}

async function report() {
  const runs = (await loadRuns()).filter((r) => !r.infraError && inStudy(r));
  if (!runs.length) fail("no runs in " + rawFile);
  const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length, sum = (l, f) => l.reduce((s, r) => s + f(r), 0);
  const count = (l) => Object.fromEntries(["pass", "test_fail", ...CAPS].map((k) => [k, l.filter((r) => r.status === k).length]));
  const arms = [...new Set(runs.map((r) => r.arm))];
  const describe = (l) => ({ runs: l.length, ...count(l), usd: +avg(l, (r) => r.usd).toFixed(2), turns: +avg(l, (r) => r.turns ?? 0).toFixed(1),
    added: +avg(l, (r) => r.lines.source.added).toFixed(1), removed: +avg(l, (r) => r.lines.source.removed).toFixed(1), testLines: +avg(l, (r) => r.lines.test.added).toFixed(1), outOfScope: l.filter((r) => r.outOfScope.length).length });
  const group = (f) => Object.fromEntries([...new Set(runs.map(f))].sort().map((k) => [k, describe(runs.filter((r) => f(r) === k))]));
  const cells = group((r) => r.era + "|" + r.arm), byTask = group((r) => r.task);
  console.table(cells); console.table(byTask);

  const total = sum(runs, (r) => r.usd), capped = runs.filter((r) => CAPS.includes(r.status)).length;
  console.log(`${runs.length} runs, ${money(total)}, ${money(total / runs.length)} each. ${capped} cut by a limit.`);
  if (capped && isPilot) console.log("Rule: a limit that cut a pilot run is raised before the full study.");
  const designs = config.designs.map((d) => ({ ...d, runs: tasks.length * 2 * (1 + d.rules.length) * d.repeats }));
  const perRun = total / runs.length;
  for (const d of designs) console.log(`  ${d.name}: ${d.runs} runs, about ${money(d.runs * perRun)}`);
  if (opt.balance) {
    const pick = affordable(perRun, Number(opt.balance), designs);
    console.log(pick ? `With ${money(Number(opt.balance))} left, the protocol picks: ${pick.name}` : `No design fits ${money(Number(opt.balance))}`);
  }

  const results = {}, repeats = isPilot ? 1 : design.repeats;
  for (const arm of arms.filter((a) => a !== "naked")) {
    const rows = [], roomy = [];
    for (const t of tasks) {
      const get = (era, a) => runs.filter((r) => r.task === t.id && r.era === era && r.arm === a);
      const four = ["old", "new"].map((e) => [get(e, "naked"), get(e, arm)]);
      if (four.flat().some((l) => l.length < repeats)) continue;
      rows.push({ old: { naked: cell(four[0][0]), rules: cell(four[0][1]) }, new: { naked: cell(four[1][0]), rules: cell(four[1][1]) } });
      if (t.room === "some") roomy.push(rows.at(-1));
    }
    if (rows.length) results[`${arm}, ${config.models.old} to ${config.models.new}`] = { ...analyze(rows, config), someRoom: roomy.length ? analyze(roomy, config).lines : null };
    else console.log(`${arm}: no task has all four cells complete yet`);
  }
  if (isPilot) console.log("This pilot measures cost and limits. It says nothing about the rules, and its runs never count.");
  else for (const [arm, r] of Object.entries(results)) {
    const pct = (x) => (x * 100).toFixed(0), show = (b, f = (x) => x) => (b ? `${pct(f(b.estimate))}% [${pct(f(b.low))}, ${pct(f(b.high))}]` : "no data");
    console.log(`\n${arm}: ${r.reading}${r.passWarning ? " (warning: the pass rate dropped more than the margin)" : ""}`);
    // Always the four together. A line count without the others is not a result.
    for (const m of ["new", "old"]) console.log(`  ${config.models[m]}, change with the rules:
    pass rate    ${pct(r.pass[m].naked)}% to ${pct(r.pass[m].rules)}%, ${show(r.pass[m].help)} points, N=${r.pass.tasks}
    lines added  ${r.lines.matched ? show(r.lines[m], (x) => Math.exp(x) - 1) : "no data"}, N=${r.lines.matched}
    cost         ${show(r.cost[m])}
    turns        ${show(r.turns[m])}
    lines added where the task leaves some room  ${r.someRoom?.matched ? show(r.someRoom[m], (x) => Math.exp(x) - 1) : "no data"}, N=${r.someRoom?.matched ?? 0}`);
  }
  await writeFile(path.join(outDir, "report.json"), JSON.stringify({ config, hash: runs[0].hash, cli: runs[0].cli, cells, byTask, results, runs }, null, 2) + "\n");
}

if (mode === "plan") {
  for (const d of config.designs) console.log(`${d === design ? "->" : "  "} ${d.name}: ${tasks.length * Object.keys(config.models).length * (1 + d.rules.length) * d.repeats} runs`);
  if (config.pilot) console.log(`Pilot: ${plan("pilot").length} runs on ${config.pilot.join(", ")}`);
  console.log(`Limits per run: ${money(config.maxUsdPerRun)}, ${config.maxTurns} turns, ${config.timeoutMs / 60000} minutes`);
} else if (mode === "report") await report();
else { await execute(); if (!config.name) await report(); }
