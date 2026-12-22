import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CLAUDE, exec, nodePath, pnpmEnv, tempDir } from "./lib.mjs";

/** Runs Claude Code on a workspace with none of the user's own configuration. */
export async function runAgent({ workspace, prompt, model, config, apiKey, baseUrl }) {
  const home = await tempDir("home");
  const claudeDir = path.join(home, ".claude");
  await mkdir(claudeDir);
  // Its own temporary folder. The default is shared with every other session on the machine. Short, because socket paths have a limit.
  const tmp = await realpath(await mkdtemp("/tmp/hrot-"));
  const userHome = os.homedir(), shared = [await realpath(os.tmpdir()), "/private/tmp", "/tmp"];
  const settings = {
    sandbox: {
      enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, failIfUnavailable: true,
      // Temporary folders hold other runs, and the graded tests while a run is being graded.
      filesystem: { denyRead: [userHome, ...shared], allowRead: [workspace, home, tmp] },
      network: { allowLocalBinding: true, allowUnixSockets: [tmp] }, // some test suites start a server, and tsx opens a socket
    },
    permissions: { deny: [`Read(/${userHome}/**)`, `Edit(/${userHome}/**)`] },
  };
  const args = [
    "-p", "--model", model, "--effort", config.effort, "--output-format", "json", "--no-session-persistence",
    "--setting-sources", "project", "--strict-mcp-config", "--permission-mode", "acceptEdits",
    "--tools", "Bash,Read,Edit,Write,Glob,Grep",
    "--max-turns", String(config.maxTurns), "--max-budget-usd", String(config.maxUsdPerRun),
    "--settings", JSON.stringify(settings),
  ];
  const env = {
    PATH: `${nodePath()}:${process.env.PATH}`, TZ: "UTC", LANG: "en_US.UTF-8", TERM: "dumb", TMPDIR: tmp, CLAUDE_CODE_TMPDIR: tmp,
    HOME: home, CLAUDE_CONFIG_DIR: claudeDir, ANTHROPIC_API_KEY: apiKey,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_TERMINAL_TITLE: "1",
    DISABLE_TELEMETRY: "1", ...pnpmEnv, DISABLE_AUTOUPDATER: "1", FORCE_PROMPT_CACHING_5M: "1",
    ...(baseUrl ? { ANTHROPIC_BASE_URL: baseUrl } : {}),
  };
  const started = Date.now();
  try {
    const run = await exec(CLAUDE, args, { cwd: workspace, env, input: prompt, timeoutMs: config.timeoutMs });
    let result = null;
    try { result = JSON.parse(run.stdout); } catch {}
    if (Array.isArray(result)) result = result.find((m) => m.type === "result") ?? null;
    return { ...run, result, durationMs: Date.now() - started };
  } finally {
    await Promise.all([home, tmp].map((d) => rm(d, { recursive: true, force: true })));
  }
}
