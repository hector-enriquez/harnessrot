// Runs Claude Code headless on a workspace, with none of the user's own configuration.
import { createServer } from "node:http";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { Stop, exec, exists, killLeftovers, remove, tempDir } from "../../core/sandbox.js";

export const RULES_NAME = "CLAUDE.md";
const OLDEST = [2, 1, 355]; // the first version tested with these flags; older ones give new models a smaller output limit
const claude = () => process.env.HARNESSROT_CLAUDE ?? "claude";

export async function version() {
  const out = (await exec(claude(), ["--version"])).stdout.trim(), v = /^(\d+)\.(\d+)\.(\d+)/.exec(out)?.slice(1).map(Number);
  if (!v) throw new Stop("Claude Code is not installed, or `claude` is not in your PATH.");
  const diff = v.map((n, i) => n - OLDEST[i]).find((d) => d) ?? 0;
  if (diff < 0) throw new Stop(`decay needs Claude Code ${OLDEST.join(".")} or later, and you have ${v.join(".")}. Update it, or point HARNESSROT_CLAUDE to a newer one.`);
  return v.join(".");
}

/** The text that Claude Code would load for a rule file: `@path` imports are put in place, as the workspace does not have those files. */
export async function readRules(file, depth = 0) {
  let fenced = false;
  const out = [];
  for (const line of (await readFile(file, "utf8")).split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced || depth >= 4) { out.push(line); continue; }
    let text = "", from = 0;
    for (const m of line.matchAll(/`[^`]*`|(?<=^|\s)@((?:~|\.{1,2})?\/?[\w.\-/]+)/g)) {
      const target = m[1] && path.resolve(path.dirname(file), m[1].replace(/^~(?=\/)/, homedir()).replace(/[.,;:]$/, ""));
      if (!target || !path.extname(target) || !(await exists(target))) continue;
      text += line.slice(from, m.index) + (await readRules(target, depth + 1)).trimEnd();
      from = m.index + m[0].length;
    }
    out.push(text + line.slice(from));
  }
  return out.join("\n");
}

export async function runAgent({ workspace, prompt, model, limits, tools, apiKey, baseUrl = process.env.ANTHROPIC_BASE_URL }) {
  const home = await tempDir("home"), claudeDir = path.join(home, ".claude");
  await mkdir(claudeDir);
  const tmp = await tempDir("t", "/tmp/hrot-"); // short, because socket paths have a limit
  const settings = {
    sandbox: {
      enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, failIfUnavailable: true,
      // The temporary folders hold other runs, and the hidden tests while a run is graded.
      filesystem: { denyRead: [...new Set([tools.home, ...tools.hidden, await realpath(tmpdir()), "/private/tmp", "/tmp"])], allowRead: [workspace, home, tmp, ...tools.read] },
      network: { allowLocalBinding: true, allowUnixSockets: [tmp] },
    },
    permissions: { deny: [tools.home, ...tools.hidden].flatMap((d) => [`Read(/${d}/**)`, `Edit(/${d}/**)`]) },
  };
  const args = [
    "-p", "--model", model, "--effort", limits.effort, "--output-format", "json", "--no-session-persistence",
    "--setting-sources", "project", "--strict-mcp-config", "--permission-mode", "acceptEdits", "--tools", "Bash,Read,Edit,Write,Glob,Grep",
    "--max-turns", String(limits.turns), "--max-budget-usd", String(limits.usd), "--settings", JSON.stringify(settings),
  ];
  const env = {
    PATH: tools.PATH, TZ: "UTC", LANG: "en_US.UTF-8", TERM: "dumb", TMPDIR: tmp, CLAUDE_CODE_TMPDIR: tmp, HOME: home, CLAUDE_CONFIG_DIR: claudeDir, ANTHROPIC_API_KEY: apiKey,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_TERMINAL_TITLE: "1", DISABLE_TELEMETRY: "1", DISABLE_AUTOUPDATER: "1",
    FORCE_PROMPT_CACHING_5M: "1", ...(baseUrl ? { ANTHROPIC_BASE_URL: baseUrl } : {}),
  };
  const started = Date.now();
  try {
    const run = await exec(claude(), args, { cwd: workspace, env, input: prompt, timeoutMs: limits.minutes * 60_000, agent: true });
    let result = null;
    try { result = JSON.parse(run.stdout); } catch {}
    if (Array.isArray(result)) result = result.find((m) => m.type === "result") ?? null;
    return { ended: endOf(run, result), usd: result?.total_cost_usd ?? null, turns: result?.num_turns ?? null, ms: Date.now() - started, error: String(result?.result ?? run.stderr).trim().slice(0, 300) };
  } finally { await killLeftovers(workspace, home, tmp); await Promise.all([home, tmp].map(remove)); }
}

/** "done", the limit that cut the run, or "error" when the run says nothing about the model. */
function endOf(run, result) {
  if (run.timedOut) return "time_cap";
  if (result?.subtype === "error_max_budget_usd") return "budget_cap";
  if (result?.subtype === "error_max_turns") return "turn_cap";
  return !result || result.is_error || result.subtype !== "success" ? "error" : "done";
}

/**
 * Free rehearsal with the real Claude Code and a fake model on this computer, which asks for one command.
 * Returns what the first request carried and the end of what the command printed, with its exit code.
 */
export async function rehearse({ command, ...run }) {
  // From a file, because Claude Code shortens a long output and asks about commands with variables.
  const script = "harnessrot-rehearsal.sh";
  await writeFile(path.join(run.workspace, script), `(\n${command}\n) > "$TMPDIR/out.txt" 2>&1\ncode=$?\ntail -c 1500 "$TMPDIR/out.txt"\necho "exit code: $code"\n`);
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req.setEncoding("utf8")) body += c;
    if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) { res.writeHead(404).end("{}"); return; }
    const parsed = JSON.parse(body), first = requests.push(parsed) === 1;
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    res.writeHead(200, { "content-type": "text/event-stream" });
    send("message_start", { message: { id: "msg_" + requests.length, type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    send("content_block_start", { index: 0, content_block: first ? { type: "tool_use", id: "toolu_1", name: "Bash", input: {} } : { type: "text", text: "" } });
    send("content_block_delta", { index: 0, delta: first ? { type: "input_json_delta", partial_json: JSON.stringify({ command: `sh ${script}`, description: "Run the tests", timeout: 540_000 }) } : { type: "text_delta", text: "Done." } });
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: first ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
    send("message_stop", {});
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const end = await runAgent({ ...run, apiKey: "sk-ant-rehearsal-not-a-key", baseUrl: `http://127.0.0.1:${server.address().port}` });
    const result = requests[1]?.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).find((c) => c.type === "tool_result")?.content;
    return { ...end, request: JSON.stringify(requests[0] ?? ""), output: typeof result === "string" ? result : (result ?? []).map((c) => c.text ?? "").join("") };
  } finally { server.closeAllConnections(); server.close(); }
}
