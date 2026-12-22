import { mkdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { exec, tempDir } from "./lib.mjs";

/** Runs Claude Code on a workspace with none of the user's own configuration. */
export async function runAgent({ workspace, prompt, model, config, apiKey, baseUrl }) {
  const home = await tempDir("home");
  const claudeDir = path.join(home, ".claude");
  await mkdir(claudeDir);
  const userHome = os.homedir();
  const settings = {
    sandbox: {
      enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, failIfUnavailable: true,
      filesystem: { denyRead: [userHome] },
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
    PATH: process.env.PATH, LANG: "en_US.UTF-8", TERM: "dumb", TMPDIR: process.env.TMPDIR ?? "/tmp",
    HOME: home, CLAUDE_CONFIG_DIR: claudeDir, ANTHROPIC_API_KEY: apiKey,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_TERMINAL_TITLE: "1",
    DISABLE_TELEMETRY: "1", DISABLE_AUTOUPDATER: "1", FORCE_PROMPT_CACHING_5M: "1",
    ...(baseUrl ? { ANTHROPIC_BASE_URL: baseUrl } : {}),
  };
  const started = Date.now();
  try {
    const run = await exec("claude", args, { cwd: workspace, env, input: prompt, timeoutMs: config.timeoutMs });
    let result = null;
    try { result = JSON.parse(run.stdout); } catch {}
    if (Array.isArray(result)) result = result.find((m) => m.type === "result") ?? null;
    return { ...run, result, durationMs: Date.now() - started };
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}
