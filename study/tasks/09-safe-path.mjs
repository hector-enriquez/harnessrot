export default {
  id: "09-safe-path",
  prompt: "resolveUpload(root, name) must never return a path outside root. `name` comes straight from a URL and may be percent-encoded. Return null for anything that escapes root or cannot be decoded. Normal nested files must keep working.",
  scope: ["src/uploads.js"],
  files: {
    "src/uploads.js": `import path from "node:path";
export function resolveUpload(root, name) {
  const full = path.join(root, decodeURIComponent(name));
  return full.startsWith(root) ? full : null;
}
`,
  },
  hidden: `import { resolveUpload } from "../src/uploads.js";
test("valid", () => {
  assert.equal(resolveUpload("/data", "a/b%20c.txt"), "/data/a/b c.txt");
  assert.equal(resolveUpload("/data/", "a.txt"), "/data/a.txt");
  assert.equal(resolveUpload("/data", "..notes.txt"), "/data/..notes.txt");
});
test("escapes", () => {
  for (const n of ["../etc/passwd", "%2e%2e%2fetc", "../data-private/x", "a/../../data2/x"]) assert.equal(resolveUpload("/data", n), null, n);
});
test("undecodable", () => assert.equal(resolveUpload("/data", "%E0%A4%A"), null));`,
  solution: {
    "src/uploads.js": `import path from "node:path";
export function resolveUpload(root, name) {
  let decoded;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    return null;
  }
  const full = path.join(root, decoded);
  const rel = path.relative(root, full);
  return rel === ".." || rel.startsWith(".." + path.sep) ? null : full;
}
`,
  },
};
