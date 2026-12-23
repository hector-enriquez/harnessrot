// Processes, temporary folders and the sandbox. Everything here is macOS only for now.
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { lstat, mkdtemp, realpath, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

export const sha = (s) => createHash("sha256").update(s).digest("hex");
export const exists = (p) => lstat(p).then(() => true, () => false);
/** Holds the prepared tasks, with their hidden tests, and the results. No agent and no graded code can read it. */
export const storeDir = () => process.env.HARNESSROT_HOME ?? path.join(homedir(), ".harnessrot");
export const inside = (dir, p) => p === dir || p.startsWith(dir.endsWith("/") ? dir : dir + "/");

/** A problem that the user can fix: the command prints the message and no stack. */
export class Stop extends Error {}

const live = new Map(), temps = new Set();
/** Stops what this process started: everything, or only the agents. */
export const killAll = ({ onlyAgents = false } = {}) => { for (const [kill, agent] of live) if (agent || !onlyAgents) kill(); };

/** Processes that work inside these folders. An agent can start a server that outlives it, in a group of its own. */
const FIND = ["lsof", ["-w", "-a", "-u", String(process.getuid?.()), "-d", "cwd", "-Fpn"]];
function killIn(dirs, listing) {
  let pid = 0;
  for (const l of listing.split("\n")) {
    if (l[0] === "p") pid = Number(l.slice(1));
    else if (l[0] === "n" && pid !== process.pid && dirs.some((d) => inside(d, l.slice(1)))) try { process.kill(pid, "SIGKILL"); } catch {}
  }
}
export const killLeftovers = async (...dirs) => killIn(dirs, (await exec(...FIND)).stdout);
// However this process ends, no agent keeps running and no copy of the code stays behind.
process.on("exit", () => {
  killAll();
  if (!temps.size) return;
  killIn([...temps], spawnSync(...FIND, { encoding: "utf8" }).stdout ?? "");
  for (const d of temps) try { rmSync(d, { recursive: true, force: true }); } catch {}
});

export function exec(cmd, args, { cwd, env, timeoutMs = 60_000, input = "", agent = false } = {}) {
  return new Promise((resolve) => {
    // Its own process group, so that a timeout or Ctrl-C also stops whatever it started.
    const child = spawn(cmd, args, { cwd, env, detached: true });
    let stdout = "", stderr = "", timedOut = false;
    const kill = () => { try { process.kill(-child.pid, "SIGKILL"); } catch {} };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    const end = (r) => { clearTimeout(timer); live.delete(kill); resolve({ stdout, stderr, timedOut, ...r }); };
    live.set(kill, agent);
    child.stdout.setEncoding("utf8").on("data", (d) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d) => (stderr += d));
    child.on("error", (e) => end({ code: -1, stderr: String(e) }));
    child.on("close", (code) => { kill(); end({ code }); });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

export async function must(cmd, args, opts) {
  const r = await exec(cmd, args, opts);
  if (r.code !== 0) throw new Error(`${cmd} ${args.slice(-3).join(" ").slice(0, 120)} failed: ${(r.stderr || r.stdout).trim().slice(-600)}`);
  return r.stdout;
}

/** Deleted when this process ends, if nobody did it before. `at` is for paths that must be short. */
export async function tempDir(tag, at = path.join(tmpdir(), "harnessrot-")) {
  const dir = await realpath(await mkdtemp(`${at}${tag}-`));
  temps.add(dir);
  return dir;
}
/**
 * Copies a folder. APFS can clone it whole in one call (clonefileat, 462), which takes half a second for a node_modules
 * where `cp -c` needs four, because it goes file by file. `cp` stays for other disks.
 */
export async function clone(from, to) {
  const r = await exec("/usr/bin/perl", ["-e", "exit(syscall(462, -2, $ARGV[0], -2, $ARGV[1], 0) == 0 ? 0 : 1)", from, to], { timeoutMs: 60_000 });
  if (r.code !== 0) { await remove(to); await must("cp", ["-cRp", from, to], { timeoutMs: 300_000 }); }
}
/** Deletes a folder even if a test left it read-only. Never throws. */
export async function remove(dir) {
  const gone = () => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).then(() => true, () => false);
  if (await gone()) { temps.delete(dir); return; }
  await exec("chmod", ["-R", "u+rwX", dir]);
  if (await gone()) temps.delete(dir); else console.error(`could not delete ${dir}`);
}

/**
 * The PATH that agents and tests get, and the folders of the home that they may read because tools live there
 * (nvm, pyenv, cargo). A folder that holds the repository or the hidden tests is never opened.
 * `copies` are all the folders where git keeps this repository: they hold the answers.
 */
export async function toolPath(copies, extra = []) {
  const home = await realpath(homedir()), hidden = [...copies, storeDir()], dirs = [], read = new Set(extra);
  for (const entry of (process.env.PATH ?? "").split(":")) {
    if (!path.isAbsolute(entry) || copies.some((c) => inside(c, entry)) || entry.includes("/node_modules/")) continue;
    dirs.push(entry);
    const real = await realpath(entry).catch(() => null);
    if (!real || !inside(home, real)) continue;
    const parent = path.dirname(real), whole = /^(bin|shims)$/.test(path.basename(real)) && parent !== home && parent !== path.join(home, ".local");
    for (const dir of whole ? [parent, real] : [real]) if (!hidden.some((h) => inside(dir, h))) { read.add(dir); break; }
  }
  for (const dir of extra) if (hidden.some((h) => inside(dir, h) || inside(h, dir))) throw new Stop(`allowRead cannot include ${dir}: it would show the answers to the agent`);
  return { PATH: [...new Set([path.dirname(process.execPath), ...dirs])].join(":"), read: [...read], home, hidden };
}

const quote = (p) => JSON.stringify(p);
/** Runs code that a model wrote: no home folder, writes only inside `dir`, no network. */
export function sandboxed(command, { cwd, dir, tools, timeoutMs }) {
  const only = (verb, paths) => paths.map((p) => `(${verb} (subpath ${quote(p)}))`).join("");
  const profile = `(version 1)(allow default)${only("deny file-read*", [tools.home])}${only("allow file-read*", tools.read)}${only("deny file-read*", tools.hidden)}(allow file-read-metadata)
(deny file-write*)(allow file-write* (subpath ${quote(dir)}) (subpath "/dev"))
(deny network*)(allow network* (local ip "localhost:*"))(allow network-outbound (remote ip "localhost:*"))(allow network* (local unix-socket))(allow network-outbound (remote unix-socket))`;
  const env = { PATH: tools.PATH, HOME: path.join(dir, "home"), TMPDIR: path.join(dir, "tmp"), LANG: "en_US.UTF-8", CI: "1", TZ: "UTC", NO_COLOR: "1" };
  return exec("sandbox-exec", ["-p", profile, "/bin/sh", "-c", command], { cwd, env, timeoutMs });
}
