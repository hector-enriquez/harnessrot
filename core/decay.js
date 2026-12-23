// The `decay` command: find tasks, show the plan, run it under a budget and read the result.
import { appendFileSync, unlinkSync } from "node:fs";
import { appendFile, mkdir, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { defaultDir, findTranscripts, scanAll } from "../adapters/claude-code/index.js";
import { RULES_NAME, readRules, rehearse, runAgent, version } from "../adapters/claude-code/run.js";
import { modelChange } from "./audit.js";
import { renderDecay, renderPlan } from "./render-decay.js";
import { Stop, exists, inside, killAll, sha, storeDir, toolPath } from "./sandbox.js";
import { MIN_TASKS, analyze, cell } from "./stats.js";
import { createWorkspace, dropWorkspace, findCommits, git, grade, guessCommands, passesBefore, prepare, promptFor, taskId, testCommand } from "./tasks.js";

const FILE = "harnessrot.json";
const LIMITS = { usd: 2.5, turns: 40, minutes: 20, effort: "high" }; // per run, the same as in the launch study
const STUDY_USD = 0.5; // what one run cost on average in the launch study
const say = (s) => console.error(s);

async function repository() {
  if (process.platform !== "darwin") throw new Stop("decay only works on macOS for now: it relies on sandbox-exec to grade code that a model wrote.");
  const root = (await git(process.cwd(), ["rev-parse", "--show-toplevel"]).catch(() => { throw new Stop("Run this inside a git repository."); })).trim();
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => interrupt(s));
  return root;
}
/** What a signal does. While paid runs are on their way, `decay` puts a softer one here. */
let interrupt = () => process.exit(130);
/** Every folder where git keeps this repository. Other worktrees hold the answers too. */
export async function copies(root) {
  const list = (await git(root, ["worktree", "list", "--porcelain"])).split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9));
  const all = [root, path.resolve(root, (await git(root, ["rev-parse", "--git-common-dir"])).trim()), ...list];
  return [...new Set(await Promise.all(all.map((d) => realpath(d).catch(() => d))))];
}
const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
const absolute = (root, f) => path.resolve(root, f.replace(/^~(?=\/)/, homedir()));

async function loadConfig(root) {
  const c = await readJson(path.join(root, FILE)).catch((e) => { throw new Stop(e.code === "ENOENT" ? `No ${FILE} here. Start with: harnessrot decay init` : `${FILE}: ${e.message}`); });
  const config = { setup: "", repeats: 1, margin: 0.1, concurrency: 3, allowRead: [], ...c, limits: { ...LIMITS, ...c.limits } };
  const bad = (why) => { throw new Stop(`${FILE}: ${why}`); }, positive = (n) => typeof n === "number" && n > 0;
  if (typeof config.rules !== "string") bad('"rules" must be the path of a rule file');
  if (typeof config.test !== "string" || !config.test) bad('"test" must be a command');
  if (typeof config.models?.new !== "string") bad('"models.new" is missing');
  if (config.models.old === config.models.new) bad("the two models are the same");
  if (!Array.isArray(config.tasks) || !config.tasks.length) bad('"tasks" is empty');
  for (const t of config.tasks) if (!/^[0-9a-f]{7,64}$/.test(t?.commit) || typeof t.prompt !== "string" || !t.prompt.trim()) bad('each task needs a "commit" and a "prompt"');
  if (new Set(config.tasks.map((t) => t.commit)).size < config.tasks.length) bad("a commit is there twice");
  for (const k of ["repeats", "concurrency"]) if (!Number.isInteger(config[k]) || config[k] < 1) bad(`"${k}" must be a whole number, 1 or more`);
  for (const k of ["usd", "turns", "minutes"]) if (!positive(config.limits[k])) bad(`"limits.${k}" must be a number above 0`);
  if (!positive(config.margin) || config.margin >= 1) bad('"margin" must be between 0 and 1, for example 0.1 for 10 points');
  config.tasks = config.tasks.map((t) => ({ ...t, id: taskId(config, t) }));
  return config;
}

async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { while (queue.length) await work(queue.shift()); }));
}

/** Writes harnessrot.json with commits that can work as tasks. Free. */
export async function init(opt) {
  const root = await repository(), file = path.join(root, FILE);
  if (await exists(file)) throw new Stop(`${FILE} already exists. Edit it, or delete it to start again.`);
  const wanted = Number(opt.tasks ?? MIN_TASKS);
  if (!Number.isInteger(wanted) || wanted < 1) throw new Stop("--tasks must be a whole number, 1 or more");

  let rules = opt.rules;
  for (const f of ["CLAUDE.md", ".claude/CLAUDE.md", "AGENTS.md"]) if (!rules && (await exists(path.join(root, f)))) rules = f;
  if (!rules) throw new Stop("No CLAUDE.md or AGENTS.md here. Choose a rule file with --rules <file>.");
  const given = opt.rules ? path.resolve(opt.rules.replace(/^~(?=\/)/, homedir())) : path.join(root, rules);
  if (!(await exists(given))) throw new Stop(`${rules} does not exist.`);
  rules = inside(root, given) ? path.relative(root, given) : given.replace(homedir() + "/", "~/");

  const pkg = await readJson(path.join(root, "package.json")).catch(() => null), guess = await guessCommands(root, pkg);
  const test = opt.test ?? guess.test, setup = opt.setup ?? guess.setup;
  if (!test) throw new Stop(`Could not tell how your tests run. Say it, with {files} where the test files go:\n  harnessrot decay init --test "python3 -m pytest {files}" --setup ""`);

  const logs = await findTranscripts(defaultDir(), Date.now() - 60 * 86_400_000).then((f) => scanAll(f, Date.now() - 60 * 86_400_000), () => []);
  const seen = modelChange(logs.flatMap((t) => t.events ?? []).filter((e) => e.usage && e.counts));
  const models = seen ? { old: seen.previous, new: seen.current } : { old: "claude-opus-5-5", new: "claude-opus-5-6" };

  const commits = await findCommits(root), tasks = [], config = { setup, test }, tools = await toolPath(await copies(root));
  say(`${commits.length} commits change code and tests. Checking them, newest first, until ${wanted} work. This is free.`);
  const reasons = new Map();
  await pool(commits.map((c, i) => ({ ...c, i })), 3, async (c) => {
    if (tasks.length >= wanted) return;
    const r = await prepare(root, { ...c, id: taskId(config, c) }, config, tools);
    if (r.bad) reasons.set(r.bad, (reasons.get(r.bad) ?? 0) + 1); else if (tasks.length < wanted) tasks.push(c);
    say(`  ${r.bad ? "skip" : "ok  "} ${c.commit.slice(0, 8)} ${c.prompt.split("\n")[0].slice(0, 70)}${r.bad ? `\n       ${r.bad.slice(0, 200)}` : ""}`);
  });
  if (!tasks.length) throw new Stop(`No commit works as a task.${commits.length ? " The usual cause is the test or setup command: set them with --test and --setup." : ""}`);
  tasks.sort((a, b) => a.i - b.i);
  await writeFile(file, JSON.stringify({ rules, models, setup, test, repeats: 1, tasks: tasks.map(({ commit, prompt }) => ({ commit, prompt })) }, null, 2) + "\n");
  const thin = tasks.filter((t) => !t.prompt.includes("\n") && t.prompt.length < 60).length;
  say(`\nWrote ${FILE} with ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}.`);
  say(`Read the prompts before you spend: the agent gets only that text. It must be enough to write the change without seeing the tests.${thin ? ` ${thin} of them are very short.` : ""}`);
  if (tasks.length < MIN_TASKS) say(`A verdict needs at least ${MIN_TASKS} tasks.`);
  say("Then see the plan and its cost: harnessrot decay");
}

/** One pass over every task before the second repeat, so that a budget that ends early still leaves whole tasks. */
export function planRuns(config, study) {
  const order = (s) => sha(study + s), runs = [];
  for (const task of config.tasks) for (const era of config.models.old ? ["old", "new"] : ["new"]) for (const arm of ["without", "with"]) for (let repeat = 0; repeat < config.repeats; repeat++)
    runs.push({ key: sha([study, task.id, task.prompt, config.models[era], arm, repeat].join("\0")).slice(0, 20), task: task.id, commit: task.commit, era, model: config.models[era], arm, repeat });
  const rank = (r) => [String(r.repeat).padStart(4, "0"), order(r.task), order(r.key)].join();
  return runs.map((r) => [rank(r), r]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, r]) => r);
}

const total = (runs) => runs.reduce((s, r) => s + r.usd, 0);

/**
 * The runs that count, one for each key. A run that broke twice after it cost money counts as not solved: it would
 * break again, and paying for it in every session would never end. An error without cost is about the setup, not the model.
 */
export function settled(runs) {
  const out = new Map(), broke = new Map();
  for (const r of runs) {
    if (r.status !== "error") out.set(r.key, r);
    else if (r.usdKnown && r.usd > 0 && !r.interrupted) broke.set(r.key, [...(broke.get(r.key) ?? []), r]);
  }
  for (const [key, l] of broke) if (l.length >= 2 && !out.has(key)) out.set(key, { ...l.at(-1), status: "broke", passed: false, lines: 0 });
  return out;
}

/** Everything the report needs, from the plan and the runs so far. */
export function summarize(config, plan, all) {
  // The model of a run can be "new" in one plan and "old" in the next, so the plan says which one it is.
  const planned = new Map(plan.map((r) => [r.key, r])), runs = all.filter((r) => planned.has(r.key)), valid = [...settled(runs).values()].map((r) => ({ ...r, ...planned.get(r.key) }));
  const known = valid.filter((r) => r.usdKnown !== false);
  const eras = config.models.old ? ["old", "new"] : ["new"], rows = [], tasks = [];
  for (const t of config.tasks) {
    const of = (era, arm) => valid.filter((r) => r.task === t.id && r.era === era && r.arm === arm);
    const cells = eras.map((e) => [e, { without: of(e, "without"), with: of(e, "with") }]);
    tasks.push({ commit: t.commit, title: t.prompt.split("\n")[0], passed: Object.fromEntries(cells.map(([e, c]) => [e, Object.fromEntries(Object.entries(c).map(([arm, l]) => [arm, `${l.filter((r) => r.passed).length}/${l.length}`]))])) });
    if (cells.every(([, c]) => c.without.length && c.with.length)) rows.push(Object.fromEntries(cells.map(([e, c]) => [e, { without: cell(c.without), with: cell(c.with) }])));
  }
  const result = analyze(rows, config), complete = valid.length === plan.length;
  if (!complete) { delete result.verdict; if (result.decay) delete result.decay.found; } // no peeking: a result read early is not the one that was planned
  return {
    models: config.models, rules: config.rules, margin: config.margin, planned: plan.length, done: valid.length, complete, usd: total(runs), usdIsMost: runs.some((r) => r.usdKnown === false), usdPerRun: known.length ? total(known) / known.length : null,
    cut: valid.filter((r) => r.status.endsWith("_cap")).length, broke: valid.filter((r) => r.status === "broke").length, errors: runs.filter((r) => r.status === "error").length, versions: [...new Set(valid.map((r) => r.version))], ...result, perTask: tasks,
  };
}

/** Free check with a fake model: the rules arrive, nothing else does, and the agent can run the tests. */
async function rehearsal(config, rules, ready, tools) {
  let task = config.tasks[0], files = [];
  const options = config.tasks.flatMap((t) => ready.get(t.id).tryable.map((l) => [t, l])).slice(0, 6);
  for (const [t, l] of options) if (await passesBefore(t, l, config, tools)) { task = t; files = l; break; }
  if (!files.length) say("  Found no test that passes before these commits, so this cannot check that the agent can run tests.");
  const mark = `harnessrot-rehearsal-${sha(rules.text).slice(0, 12)}`;
  const command = files.length ? testCommand(task.test ?? config.test, files) : "true";
  const one = async (r) => {
    const workspace = await createWorkspace(task, r);
    try { return await rehearse({ command, workspace, prompt: promptFor(task, config), model: config.models.new, limits: config.limits, tools }); } finally { await dropWorkspace(workspace); }
  };
  const [without, withRules] = await Promise.all([one(null), one({ ...rules, text: `${rules.text}\n\n${mark}\n` })]);
  for (const r of [without, withRules]) if (r.ended !== "done") throw new Stop(`Claude Code did not work in the free rehearsal (${r.ended}): ${r.error}`);
  if (!withRules.request.includes(mark)) throw new Stop("The rules did not reach the model in the free rehearsal. Nothing was spent.");
  if (without.request.includes(mark) || /Contents of [^"]*CLAUDE\.md/.test(without.request)) throw new Stop("Some rules reached the model in the arm without rules. Nothing was spent.");
  if (files.length && !/exit code: 0\b/.test(without.output)) throw new Stop(`The agent cannot run your tests inside its sandbox. Nothing was spent. If a tool lives in your home folder, add its folder to "allowRead" in ${FILE}.\n\n${without.output.slice(-1200)}`);
}

/** Two commands at once would pay twice for the same runs. A lock whose process is gone does not count. */
async function lock(file) {
  const pid = Number(await readFile(file, "utf8").catch(() => 0));
  if (pid) {
    let alive = true;
    try { process.kill(pid, 0); } catch (e) { alive = e.code === "EPERM"; }
    if (alive) throw new Stop(`decay is already running for this repository (process ${pid}).`);
    await unlink(file).catch(() => {});
  }
  await writeFile(file, String(process.pid), { flag: "wx" }).catch(() => { throw new Stop("decay is already running for this repository."); });
  process.on("exit", () => { try { unlinkSync(file); } catch {} });
}

export async function decay(opt) {
  const root = await repository(), config = await loadConfig(root), budget = opt["max-budget"] === undefined ? null : Number(opt["max-budget"]);
  const text = await readRules(absolute(root, config.rules)).catch(() => { throw new Stop(`Cannot read the rules in ${config.rules}`); });
  if (!text.trim()) throw new Stop(`${config.rules} is empty.`);
  const rules = { name: RULES_NAME, text }, study = sha(JSON.stringify([text, config.limits])).slice(0, 16);
  const plan = planRuns(config, study), folder = path.join(storeDir(), "results"), file = path.join(folder, `${path.basename(root)}-${sha(root).slice(0, 8)}.jsonl`);
  const load = async () => (await readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const show = async () => { const s = summarize(config, plan, await load()); console.log(opt.json ? JSON.stringify(s, null, 2) : renderDecay(s, { color: process.stdout.isTTY && !process.env.NO_COLOR })); };

  const before = summarize(config, plan, await load()), left = plan.length - before.done;
  if (budget === null || !left) {
    if (before.done || opt.json) await show();
    if (left && !opt.json) console.log(renderPlan(before, { left, perRun: before.done >= 4 && before.usdPerRun ? before.usdPerRun : STUDY_USD, measured: before.done >= 4 && !!before.usdPerRun, limits: config.limits, tasks: config.tasks.length }));
    return;
  }

  if (!(budget >= config.limits.usd)) throw new Stop(`--max-budget must be at least ${config.limits.usd}, the limit of one run in US dollars ("limits.usd" in ${FILE}).`);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Stop("Set ANTHROPIC_API_KEY. A subscription is never used for this.");
  await mkdir(folder, { recursive: true });
  await lock(file + ".lock");
  const cli = await version(), tools = await toolPath(await copies(root), config.allowRead.map((d) => absolute(root, d))), ready = new Map();

  say("Checking the tasks and rehearsing with a fake model. This is free.");
  await pool(config.tasks, 3, async (t) => {
    const r = await prepare(root, t, config, tools);
    ready.set(t.id, r);
    if (r.bad) say(`  bad  ${t.commit.slice(0, 8)} ${r.bad}${r.output ? "\n" + r.output : ""}`);
  });
  if ([...ready.values()].some((r) => r.bad)) throw new Stop(`Remove or fix the bad tasks in ${FILE}. Nothing was spent.`);
  await rehearsal(config, rules, ready, tools);

  const finished = settled(await load()), queue = plan.filter((r) => !finished.has(r.key));
  let spent = 0, largest = config.limits.usd, errors = 0, stop = "", interrupted = false, n = 0;
  const flying = new Set();
  interrupt = (signal) => {
    if (interrupted || signal === "SIGHUP") { // no time to wait: write down what these runs could have cost
      for (const r of flying) appendFileSync(file, JSON.stringify({ ...r, status: "error", usd: config.limits.usd, usdKnown: false, interrupted: true }) + "\n");
      process.exit(130);
    }
    interrupted = true;
    stop ||= "you stopped it";
    say("Stopping the agents, and grading what they already finished. Press Ctrl-C again to leave now.");
    killAll({ onlyAgents: true });
  };
  const goal = queue.length;
  say(`${goal} runs to go, up to $${budget.toFixed(2)} in this session. Ctrl-C stops it, and the same command continues.`);

  async function one(run) {
    const task = config.tasks.find((t) => t.id === run.task), workspace = await createWorkspace(task, run.arm === "with" ? rules : null);
    try {
      if (stop) return null; // it changed while the workspace was copied, and nothing was spent
      const a = await runAgent({ workspace, prompt: promptFor(task, config), model: run.model, limits: config.limits, tools, apiKey });
      // With no cost reported (killed or crashed) it counts as the whole limit, so that the budget is never exceeded unseen.
      const r = { ...run, at: new Date().toISOString(), version: cli, usd: a.usd ?? config.limits.usd, usdKnown: a.usd !== null, turns: a.turns, ms: a.ms };
      if (a.ended === "error") return { ...r, status: "error", error: a.error, interrupted: interrupted || undefined };
      // The run is paid, so it is always written down, even if the grading breaks.
      const g = await grade(task, ready.get(task.id), workspace, config, tools, run.arm === "with" ? RULES_NAME : undefined).catch((e) => ({ broken: `could not grade it: ${e.message}` }));
      if (g.broken) return { ...r, status: "error", error: g.broken.slice(0, 300) };
      const status = a.ended === "done" ? (g.testsPass ? "pass" : "fail") : a.ended;
      return { ...r, status, passed: status === "pass", testsPass: g.testsPass, lines: g.lines, testLines: g.testLines, changed: g.changed, output: status === "fail" ? g.output.slice(-1500) : undefined };
    } finally { await dropWorkspace(workspace); }
  }
  await Promise.all(Array.from({ length: config.concurrency }, async () => {
    while (!stop && queue.length) {
      // Keep the limit of one run aside for everything in flight before starting another.
      if (spent + (flying.size + 1) * largest > budget) { if (!flying.size) stop ||= "budget"; return; }
      const run = queue.shift();
      flying.add(run);
      try {
        const r = await one(run);
        if (!r) continue;
        await appendFile(file, JSON.stringify(r) + "\n");
        spent += r.usd;
        largest = Math.max(largest, r.usd); // Claude Code checks the limit after each answer, so a run can go a little over it
        errors = r.status === "error" ? errors + 1 : 0;
        if (errors >= 3) stop ||= `three errors in a row: ${r.error}`;
        const title = config.tasks.find((t) => t.id === run.task).prompt.split("\n")[0].slice(0, 44);
        say(`  ${String(++n).padStart(3)}/${goal}  ${r.status.padEnd(10)} ${r.usdKnown ? " " : "<"}$${r.usd.toFixed(2)}  ${run.model}, ${run.arm.padEnd(7)} rules  ${title}`);
      } catch (e) { stop ||= e.message; } finally { flying.delete(run); }
    }
  }));
  if (queue.length && !stop) stop = "budget";
  const { complete } = summarize(config, plan, await load());
  if (stop) say(stop === "budget" ? `Stopped with $${spent.toFixed(2)} spent: one more run could pass the limit of $${budget.toFixed(2)}. The same command continues, with a new limit.` : `Stopped: ${stop}`);
  else if (!complete) say("Some runs broke. The same command tries them once more. If they cost money and break again, they count as not solved.");
  if (stop || !complete) process.exitCode = 2;
  await show();
}
