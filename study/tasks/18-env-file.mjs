export default {
  id: "18-env-file",
  prompt: "parseEnv() fails on real .env files. Support: an optional `export ` prefix, values containing `=`, matching single or double quotes around a value (removed), `#` comments on their own line or after an unquoted value when preceded by a space, `#` kept inside quotes, blank lines, and Windows line endings. Unquoted values are trimmed.",
  scope: ["src/env.js"],
  files: {
    "src/env.js": `export function parseEnv(text) {
  const out = {};
  for (const line of text.split("\\n")) {
    const [key, value] = line.split("=");
    out[key] = value;
  }
  return out;
}
`,
  },
  hidden: `import { parseEnv } from "../src/env.js";
const eq = (text, want) => assert.deepEqual({ ...parseEnv(text) }, want);
test("basics", () => { eq("A=1\\r\\n\\r\\n# note\\r\\nexport B=x=y==\\r\\n", { A: "1", B: "x=y==" }); });
test("quotes", () => { eq("A=\\"a # b\\"\\nB=' c '\\nC=\\"\\"", { A: "a # b", B: " c ", C: "" }); });
test("comments", () => { eq("A=one two # note\\nB=a#b\\n  # indented\\nC=\\"q\\" # after", { A: "one two", B: "a#b", C: "q" }); });
test("spaces and empty", () => { eq("  A =  x  \\nB=", { A: "x", B: "" }); });`,
  solution: {
    "src/env.js": `export function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\\r?\\n/)) {
    const m = line.match(/^\\s*(?:export\\s+)?([^=#\\s]+)\\s*=\\s*(.*)$/);
    if (!m) continue;
    const quoted = m[2].match(/^(["'])(.*?)\\1\\s*(?:#.*)?$/);
    out[m[1]] = quoted ? quoted[2] : m[2].replace(/(^|\\s)#.*$/, "").trim();
  }
  return out;
}
`,
  },
};
