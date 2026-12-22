import { readdir, stat } from "node:fs/promises";
import { availableParallelism, homedir } from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";

export const defaultDir = () => path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), ".claude"), "projects");

/** Transcripts written since a date, largest first so that the workers finish together. */
export async function findTranscripts(dir, since) {
  const names = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".jsonl"));
  const files = [];
  for (let i = 0; i < names.length; i += 200) {
    files.push(...await Promise.all(names.slice(i, i + 200).map(async (n) => {
      const file = path.join(dir, n), s = await stat(file).catch(() => null);
      return s?.isFile() && s.mtimeMs >= since ? { file, bytes: s.size } : null;
    })));
  }
  return files.filter(Boolean).sort((a, b) => b.bytes - a.bytes);
}

export async function scanAll(files, since, onProgress = () => {}) {
  const queue = files.map((f) => f.file), out = [];
  const size = Math.min(8, Math.max(1, availableParallelism() - 2), queue.length);
  await Promise.all(Array.from({ length: size }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL("./worker.js", import.meta.url), { workerData: { since } });
    const next = () => { const f = queue.shift(); if (f) w.postMessage(f); else { w.terminate(); resolve(); } };
    w.on("message", (m) => { out.push(m); onProgress(out.length, files.length); next(); });
    w.on("error", reject);
    next();
  })));
  return out.sort((a, b) => (a.file < b.file ? -1 : 1));
}
