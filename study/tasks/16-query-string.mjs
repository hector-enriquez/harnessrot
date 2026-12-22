export default {
  id: "16-query-string",
  prompt: "parseQuery() loses repeated filters: `?tag=a&tag=b` should give { tag: [\"a\", \"b\"] }. A key that appears once stays a plain string. Also decode `+` as a space, keep everything after the first `=` as the value, and treat a key without `=` as an empty string. A key named like a built-in object property must behave like any other key.",
  scope: ["src/query.js"],
  files: {
    "src/query.js": `export function parseQuery(text) {
  const out = {};
  for (const part of text.replace(/^\\?/, "").split("&")) {
    const [key, value] = part.split("=");
    out[key] = decodeURIComponent(value);
  }
  return out;
}
`,
  },
  hidden: `import { parseQuery } from "../src/query.js";
const eq = (text, want) => assert.deepEqual(Object.entries(parseQuery(text)), Object.entries(want), text);
test("repeats", () => { eq("?tag=a&tag=b&tag=c&x=1", { tag: ["a", "b", "c"], x: "1" }); });
test("decoding", () => { eq("q=a+b%2Bc&my%20key=1", { q: "a b+c", "my key": "1" }); });
test("equals signs and flags", () => { eq("t=a=b==&flag&e=", { t: "a=b==", flag: "", e: "" }); });
test("empty", () => { eq("", {}); eq("?", {}); });
test("built-in names", () => {
  eq("constructor=1&toString=2", { constructor: "1", toString: "2" });
  assert.deepEqual(Object.entries(parseQuery("__proto__=x")), [["__proto__", "x"]]);
});`,
  solution: {
    "src/query.js": `const decode = (s) => decodeURIComponent(s.replaceAll("+", " "));
export function parseQuery(text) {
  const out = Object.create(null);
  for (const part of text.replace(/^\\?/, "").split("&")) {
    if (!part) continue;
    const i = part.indexOf("=");
    const key = decode(i === -1 ? part : part.slice(0, i));
    const value = i === -1 ? "" : decode(part.slice(i + 1));
    out[key] = key in out ? [].concat(out[key], value) : value;
  }
  return out;
}
`,
  },
};
