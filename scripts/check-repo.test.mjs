// Free checks on the repository itself: JSON parses, scripts parse, local links and images exist, no obvious keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" })
  .trim().split("\n").filter((f) => existsSync(path.join(root, f)));
const read = (f) => readFileSync(path.join(root, f), "utf8");
const slug = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

test("JSON files parse", () => {
  for (const f of files.filter((f) => f.endsWith(".json"))) assert.doesNotThrow(() => JSON.parse(read(f)), f);
});
test("scripts parse", () => {
  for (const f of files.filter((f) => /\.m?js$/.test(f))) execFileSync(process.execPath, ["--check", path.join(root, f)]);
});
test("local links, headings and images exist", () => {
  const broken = [];
  for (const f of files.filter((f) => f.endsWith(".md"))) {
    const text = read(f).replace(/```[\s\S]*?```/g, "");
    for (const m of text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)) {
      const link = m[1] ?? m[2];
      if (/^[a-z]+:/i.test(link)) continue;
      const [file, anchor] = link.split("#"), target = file ? path.join(path.dirname(f), file) : f;
      if (!existsSync(path.join(root, target))) broken.push(`${f}: ${link}`);
      else if (anchor && ![...read(target).matchAll(/^#+ (.+)$/gm)].some((h) => slug(h[1]) === anchor)) broken.push(`${f}: ${link}`);
    }
  }
  assert.deepEqual(broken, []);
});
test("no API keys", () => {
  const key = /sk-ant-api\d\d-[\w-]{20,}|sk-proj-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,}/;
  for (const f of files.filter((f) => !/\.(png|svg)$/.test(f))) assert.ok(!key.test(read(f)), `${f} looks like it holds a key`);
});
