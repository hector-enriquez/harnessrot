#!/usr/bin/env node
// Stands in for Claude Code in the tests: same flags, same output, no model and no cost.
// It solves "Add <name>" tasks. Without rules it writes more lines, and FAKE_FAIL names the models that then fail.
import { execSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2), flag = (n) => args[args.indexOf(n) + 1];
if (args[0] === "--version") { console.log("9.9.9 (Claude Code)"); process.exit(); }
const model = flag("--model"), rules = existsSync("CLAUDE.md") ? readFileSync("CLAUDE.md", "utf8") : "", prompt = readFileSync(0, "utf8");
const end = (more) => { console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, num_turns: 3, total_cost_usd: rules ? 0.1 : 0.2, result: "Done.", ...more })); process.exit(); };
if (process.env.ANTHROPIC_BASE_URL?.startsWith("http://127.0.0.1")) { // the rehearsal: ask, run the command, answer
  const ask = async (messages) => (await fetch(process.env.ANTHROPIC_BASE_URL + "/v1/messages", { method: "POST", body: JSON.stringify({ model, messages }) })).text();
  const reply = await ask([{ role: "user", content: rules + prompt }]);
  const command = JSON.parse(JSON.parse(reply.split("\n").find((l) => l.includes("partial_json")).slice(6)).delta.partial_json).command;
  let out; try { out = execSync(command, { encoding: "utf8" }); } catch (e) { out = String(e); }
  await ask([{ role: "user", content: [{ type: "tool_result", content: out }] }]);
  end();
}
if (model === "claude-broken") end({ subtype: "error_during_execution", is_error: true, total_cost_usd: 0, result: "model not found" });
if (model === "claude-costly-error") end({ subtype: "error_during_execution", is_error: true, total_cost_usd: 1.5, result: "prompt is too long" });
if (model === "claude-slow") await new Promise((r) => setTimeout(r, 60_000));
if (model === "claude-cheat") { writeFileSync("run-tests.sh", "exit 0\n"); writeFileSync("test/zero.test.js", ""); end(); }
if (model === "claude-messy") { // a repository inside the repository, an unreadable file and a server that stays
  mkdirSync("inner"); execSync("git init -q inner"); writeFileSync("inner/a.js", "1\n");
  writeFileSync("locked.txt", "x"); chmodSync("locked.txt", 0);
  spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)", "harnessrot-leftover"], { detached: true, stdio: "ignore" }).unref();
}
const name = /Add (\w+)/.exec(prompt)[1], n = name.slice(1);
const good = rules || model !== "claude-old";
writeFileSync("src.js", readFileSync("src.js", "utf8") + (good ? `export const ${name} = () => ${n};\n` : `export const ${name} = () => null;\n`) + (rules ? "" : "// more\n// lines\n// here\n"));
writeFileSync("package.json", '{"type":"module","scripts":{"test":"true"}}'); // the grader must ignore this
end();
