// What the logs cannot tell: when a rule file last changed, and where a skill comes from.
import { execFile } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const exists = (p) => access(p).then(() => true, () => false);

/** The last commit that touched the file, or its date on disk if git does not track it or it has changes. Null if it is gone. */
export async function lastEdited(file) {
  const s = await stat(file).catch(() => null);
  if (!s) return null;
  const git = (...args) => run("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "-C", path.dirname(file), ...args], { timeout: 5000 }).then((r) => r.stdout.trim(), () => null);
  const commit = await git("log", "-1", "--format=%ct", "--", path.basename(file));
  if (!commit) return s.mtimeMs;
  return (await git("status", "--porcelain", "--", path.basename(file))) === "" ? Number(commit) * 1000 : s.mtimeMs;
}

/** "yours", "plugin <name>", or "built in" for a skill that is in no folder of yours. */
export async function skillSource(name, cwds) {
  if (name.includes(":")) return "plugin " + name.split(":")[0];
  const roots = [process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), ".claude"), ...cwds.map((c) => path.join(c, ".claude"))];
  for (const r of roots) if (await exists(path.join(r, "skills", name, "SKILL.md")) || await exists(path.join(r, "commands", name + ".md"))) return "yours";
  return "built in";
}
