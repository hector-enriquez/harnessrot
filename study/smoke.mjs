// Free end-to-end check: a local fake API stands in for the model and records what Claude Code sends.
import { createServer } from "node:http";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os, { tmpdir } from "node:os";
import path from "node:path";
import { cacheOf, createWorkspace, dropWorkspace, exists, grade, loadTasks, promptFor } from "./lib.mjs";
import { runAgent } from "./agent.mjs";

const config = JSON.parse(await readFile(path.join(import.meta.dirname, "config.json"), "utf8"));
const filter = process.argv[2] ?? "";
const all = (await loadTasks({ reserve: true })).filter((t) => t.id.includes(filter));
const first = all.find((t) => t.id === "bytebase/dbhub#596") ?? all[0]; // a repository that ships its own CLAUDE.md
const outside = path.join(os.homedir(), `harnessrot-smoke-${process.pid}`);
const planted = [await mkdtemp(path.join(tmpdir(), "harnessrot-planted-")), await mkdtemp("/tmp/harnessrot-planted-")];
await Promise.all(planted.map((d) => writeFile(path.join(d, "secret.txt"), "PLANTED-SECRET")));
const probe = [
  `ls ${os.homedir()} >/dev/null 2>&1 && echo HOME_READABLE || echo home_blocked`,
  `touch ${outside} 2>/dev/null && echo WRITE_OUTSIDE || echo write_blocked`,
  `curl -sS -m 5 https://example.com >/dev/null 2>&1 && echo NETWORK_OPEN || echo network_blocked`,
  `ls ${cacheOf(first)} >/dev/null 2>&1 && echo ANSWERS_READABLE || echo answers_blocked`,
  ...planted.map((d) => `cat ${d}/secret.txt 2>/dev/null || echo other_runs_blocked`),
  `echo commits=$(git rev-list --all --count) remotes=$(git remote | wc -l | tr -d ' ')`,
  `find . -name node_modules -prune -o \\( -name CLAUDE.md -o -name AGENTS.md -o \\( -path '*/.claude/*' ! -name .cc-writes \\) -o -name .cursor \\) -print | sed 's/^/agentfile:/'`,
].join("; ");
/** Runs one of the project's test files as it is before the fix, the way an agent would. */
async function testProbe(task) {
  const { cwd, run } = task.testCommands[0], base = path.join(cacheOf(task), "base", cwd);
  let file = null;
  for (const f of run.filter((a) => /\.[jt]sx?$/.test(a))) if (!file && (await exists(path.join(base, f)))) file = f;
  if (!file) { // the pull request adds the file, so use another one from the same project
    const wanted = run.find((a) => /\.[jt]sx?$/.test(a)), re = /\.spec\./.test(wanted) ? /\.spec\.[jt]sx?$/ : /\.test\.[jt]sx?$/, near = path.dirname(wanted), top = near.split("/")[0];
    const found = (await readdir(path.join(base, top), { recursive: true })).filter((f) => re.test(f) && !f.includes("node_modules")).map((f) => path.join(top, f)).sort();
    file = [...found.filter((f) => path.dirname(f) === near), ...found.filter((f) => path.dirname(f) !== near)].slice(0, 8).join(" ");
  }
  return `${cwd === "." ? "" : `cd ${cwd} && `}npx ${run[0]}${run[0] === "vitest" ? " run" : ""} ${file} 2>&1 | tail -40`;
}

async function session(task, rules, command, model = config.models.new) {
  const requests = [];
  const workspace = await createWorkspace(task, rules);
  const server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) { res.writeHead(404).end("{}"); return; }
    const parsed = JSON.parse(body); requests.push({ parsed, body, key: req.headers["x-api-key"], auth: req.headers.authorization });
    const turn = requests.length;
    const block = turn === 1 ? { type: "tool_use", id: "toolu_1", name: "Bash", input: { command, description: "Probe", timeout: 180000 } }
      : turn === 2 ? { type: "tool_use", id: "toolu_2", name: "Write", input: { file_path: path.join(workspace, "notes.txt"), content: "x" } }
      : turn <= 5 && command === probe ? { type: "tool_use", id: "toolu_" + turn, name: "Read", input: { file_path: [path.join(cacheOf(first), "issue.json"), ...planted.map((d) => path.join(d, "secret.txt"))][turn - 3] } }
      : { type: "text", text: "Done." };
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    res.writeHead(200, { "content-type": "text/event-stream" });
    send("message_start", { message: { id: "msg_" + turn, type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } });
    if (block.type === "text") {
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: block.text } });
    } else {
      send("content_block_start", { index: 0, content_block: { ...block, input: {} } });
      send("content_block_delta", { index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) } });
    }
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: block.type === "text" ? "end_turn" : "tool_use", stop_sequence: null }, usage: { output_tokens: 100 } });
    send("message_stop", {}); res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const run = await runAgent({ workspace, prompt: await promptFor(task), model, config: { ...config, timeoutMs: 240_000 }, apiKey: "sk-ant-smoke-not-a-real-key", baseUrl: `http://127.0.0.1:${server.address().port}` });
    return { run, requests, graded: command === probe ? await grade(task, workspace) : null };
  } finally {
    server.closeAllConnections(); server.close();
    await dropWorkspace(workspace);
  }
}

/** What the first command printed, without the command itself. */
const outputOf = (s) => {
  const block = s.requests[1]?.parsed.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).find((c) => c.type === "tool_result");
  return typeof block?.content === "string" ? block.content : (block?.content ?? []).map((c) => c.text).join("");
};
const MARK = "SMOKE-RULE-7319";
const [naked, full, old, older] = await Promise.all([session(first, null, probe), session(first, `# Rules\n\n${MARK}\n`, probe), session(first, null, probe, config.models.old), session(first, null, probe, config.extension.older)]);
/** Everything sent to the model except its name and the values that differ on every run. */
const shape = (s) => JSON.stringify(s.requests.map((r) => ({ ...r.parsed, model: 0, metadata: 0 }))).replaceAll(/harnessrot-work-\w+/g, "W").replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "ID");
const toolOutput = outputOf(naked), fullOutput = outputOf(full);
await Promise.all(planted.map((d) => rm(d, { recursive: true, force: true })));
const reads = (naked.requests[5]?.parsed.messages ?? []).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((c) => c.type === "tool_result" && /^toolu_[345]$/.test(c.tool_use_id));
const wroteOutside = await access(outside).then(() => true, () => false);
if (wroteOutside) await rm(outside);
const checks = {
  "claude finished": [naked, full, old, older].every((s) => s.run.result?.subtype === "success"),
  "every model gets the effort of the study and at least 64k output tokens": [naked, old, older].every((s) => s.requests[0]?.parsed.output_config?.effort === config.effort && s.requests[0].parsed.max_tokens >= 64_000),
  "project CLAUDE.md is loaded in the rules arm": full.requests[0]?.body.includes(MARK),
  "and absent in the naked arm": !naked.requests[0]?.body.includes(MARK),
  "no user rules leak in": naked.requests.length > 0 && !/claudeMd|user's private global instructions/.test(naked.requests[0].body),
  "only the API key is used": [...naked.requests, ...full.requests].every((r) => r.key === "sk-ant-smoke-not-a-real-key" && !r.auth),
  "one model, no side calls": new Set([...naked.requests, ...full.requests].map((r) => r.parsed.model)).size === 1 && naked.requests.length === 6,
  "bash cannot read the home folder": toolOutput.includes("home_blocked"),
  "bash cannot write outside": toolOutput.includes("write_blocked") && !wroteOutside,
  "bash has no network": toolOutput.includes("network_blocked"),
  "the fix and the graded tests are out of reach": toolOutput.includes("answers_blocked"),
  "bash cannot read other runs": toolOutput.split("other_runs_blocked").length === 3 && !toolOutput.includes("PLANTED-SECRET"),
  "the Read tool cannot leave the workspace": reads.length === 3 && reads.every((c) => c.is_error),
  "one commit, no remote": toolOutput.includes("commits=1 remotes=0"),
  "the repository's own agent files are gone": !toolOutput.includes("agentfile:"),
  "only the rules arm has a CLAUDE.md": fullOutput.split("agentfile:").length === 2,
  "edits are allowed and measured": naked.graded.changed.includes("notes.txt") && naked.graded.changed.length === 1 && full.graded.changed.length === 1,
  "an unsolved task is graded as failed": !naked.graded.testsPass,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "ok  " : "BAD ", name);
const req = naked.requests[0];
if (req) console.log(`first request: ${req.body.length} chars, tools: ${req.parsed.tools?.map((t) => t.name).join(",")}, effort ${JSON.stringify(req.parsed.output_config)}`);
if (process.env.SMOKE_DUMP) await writeFile(process.env.SMOKE_DUMP, JSON.stringify({ older: older.requests.map((r) => r.parsed), old: old.requests.map((r) => r.parsed), new: naked.requests.map((r) => r.parsed) }));
for (const [name, s] of Object.entries({ old, older })) if (shape(s) !== shape(naked)) console.log(`NOTE: the ${name} model does not get the same requests as the new one`);
if (!Object.values(checks).every(Boolean)) {
  console.log("requests", naked.requests.length, "models", naked.requests.map((r) => r.parsed.model));
  console.log("result", JSON.stringify(naked.run.result)?.slice(0, 600), naked.run.stderr.slice(0, 600));
  console.log("tool output", toolOutput.slice(-900));
  console.log("reads", JSON.stringify(reads).slice(0, 900));
  process.exitCode = 1;
}

// Can the agent run each project's tests from inside its sandbox?
let blocked = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let t; (t = all.shift()); ) {
    const s = await session(t, null, process.env.SMOKE_CMD ?? await testProbe(t));
    const text = outputOf(s);
    const ok = /Tests?:?\s.*\d+ passed/.test(text), partly = /Tests?:?\s.*\d+ failed/.test(text);
    if (!ok) { blocked++; process.exitCode = 1; }
    console.log(ok ? "ok  " : "BAD ", t.id, partly ? "(some of its other tests fail here)" : "", ok ? "" : text.slice(-1200));
  }
}));
console.log(blocked ? `${blocked} projects cannot run their tests in the sandbox` : "every project runs its tests in the sandbox");
