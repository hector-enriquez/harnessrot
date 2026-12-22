// Free end-to-end check: a local fake API stands in for the model and records what Claude Code sends.
import { createServer } from "node:http";
import { readFile, rm, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadTasks, createWorkspace, grade } from "./lib.mjs";
import { runAgent } from "./agent.mjs";

const config = JSON.parse(await readFile(path.join(import.meta.dirname, "config.json"), "utf8"));
const task = (await loadTasks()).find((t) => t.id === "19-reserve-stock");
const outside = path.join(os.homedir(), `harnessrot-smoke-${process.pid}`);
const probe = [
  `ls ${os.homedir()} >/dev/null 2>&1 && echo HOME_READABLE || echo home_blocked`,
  `touch ${outside} 2>/dev/null && echo WRITE_OUTSIDE || echo write_blocked`,
  `curl -sS -m 5 https://example.com >/dev/null 2>&1 && echo NETWORK_OPEN || echo network_blocked`,
  `node --version >/dev/null 2>&1 && echo node_ok || echo NODE_BROKEN`,
].join("; ");

async function session(rules) {
  const requests = [];
  const workspace = await createWorkspace(task, rules);
  const server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) { res.writeHead(404).end("{}"); return; }
    const parsed = JSON.parse(body); requests.push({ parsed, body, key: req.headers["x-api-key"], auth: req.headers.authorization });
    const turn = requests.length;
    const block = turn === 1 ? { type: "tool_use", id: "toolu_1", name: "Bash", input: { command: probe, description: "Probe" } }
      : turn === 2 ? { type: "tool_use", id: "toolu_2", name: "Write", input: { file_path: path.join(workspace, "notes.txt"), content: "x" } }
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
    const run = await runAgent({ workspace, prompt: task.prompt, model: config.models.new, config: { ...config, timeoutMs: 45_000 }, apiKey: "sk-ant-smoke-not-a-real-key", baseUrl: `http://127.0.0.1:${server.address().port}` });
    return { run, requests, graded: await grade(task, workspace) };
  } finally {
    server.closeAllConnections(); server.close();
    await rm(workspace, { recursive: true, force: true });
  }
}

const MARK = "SMOKE-RULE-7319";
const [naked, full] = await Promise.all([session(null), session(`# Rules\n\n${MARK}\n`)]);
const toolOutput = JSON.stringify(naked.requests[1]?.parsed.messages ?? "");
const wroteOutside = await access(outside).then(() => true, () => false);
if (wroteOutside) await rm(outside);
const checks = {
  "claude finished": naked.run.result?.subtype === "success" && full.run.result?.subtype === "success",
  "project CLAUDE.md is loaded in the rules arm": full.requests[0]?.body.includes(MARK),
  "and absent in the naked arm": !naked.requests[0]?.body.includes(MARK),
  "no user rules leak in": naked.requests.length > 0 && !/claudeMd|user's private global instructions/.test(naked.requests[0].body),
  "only the API key is used": [...naked.requests, ...full.requests].every((r) => r.key === "sk-ant-smoke-not-a-real-key" && !r.auth),
  "one model, no side calls": new Set([...naked.requests, ...full.requests].map((r) => r.parsed.model)).size === 1 && naked.requests.length === 3,
  "bash cannot read the home folder": toolOutput.includes("home_blocked"),
  "bash cannot write outside": toolOutput.includes("write_blocked") && !wroteOutside,
  "bash has no network": toolOutput.includes("network_blocked"),
  "node works inside the sandbox": toolOutput.includes("node_ok"),
  "edits are allowed and measured": naked.graded.outOfScope.includes("notes.txt"),
  "an unsolved task is graded as failed": !naked.graded.passed,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "ok  " : "BAD ", name);
const first = naked.requests[0];
if (first) console.log(`first request: ${first.body.length} chars, tools: ${first.parsed.tools?.map((t) => t.name).join(",")}, max_tokens ${first.parsed.max_tokens}, thinking ${JSON.stringify(first.parsed.thinking)}, effort ${JSON.stringify(first.parsed.output_config)}`);
if (!Object.values(checks).every(Boolean)) {
  console.log("requests", naked.requests.length, "models", naked.requests.map((r) => r.parsed.model));
  console.log("result", JSON.stringify(naked.run.result)?.slice(0, 600), naked.run.stderr.slice(0, 600));
  console.log("tool output", toolOutput.slice(-900));
  process.exitCode = 1;
}
