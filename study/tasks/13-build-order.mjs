export default {
  id: "13-build-order",
  prompt: "buildOrder(graph) maps each package to the packages it depends on, and must return every package once, dependencies first. It hangs or crashes on cycles. On a cycle, throw an Error whose message lists only the packages in the cycle, in order, ending with the first one again, for example `cycle: a -> b -> a`. Packages that appear only as a dependency must be included.",
  scope: ["src/order.js"],
  files: {
    "src/order.js": `export function buildOrder(graph) {
  const out = [];
  const visit = (name) => {
    for (const dep of graph[name]) visit(dep);
    out.push(name);
  };
  Object.keys(graph).forEach(visit);
  return out;
}
`,
  },
  hidden: `import { buildOrder } from "../src/order.js";
test("dependencies first, once", () => {
  const out = buildOrder({ app: ["ui", "db"], ui: ["core"], db: ["core"] });
  assert.deepEqual([...out].sort(), ["app", "core", "db", "ui"]);
  assert.ok(out.indexOf("core") < out.indexOf("ui") && out.indexOf("core") < out.indexOf("db"));
  assert.equal(out.at(-1), "app");
});
test("cycle lists only its members", () => {
  assert.throws(() => buildOrder({ x: ["a"], a: ["b"], b: ["c"], c: ["a"] }), { message: "cycle: a -> b -> c -> a" });
  assert.throws(() => buildOrder({ a: ["a"] }), { message: "cycle: a -> a" });
});`,
  solution: {
    "src/order.js": `export function buildOrder(graph) {
  const done = new Set();
  const visit = (name, path) => {
    if (done.has(name)) return;
    const seen = path.indexOf(name);
    if (seen !== -1) throw new Error("cycle: " + [...path.slice(seen), name].join(" -> "));
    for (const dep of graph[name] ?? []) visit(dep, [...path, name]);
    done.add(name);
  };
  for (const name of Object.keys(graph)) visit(name, []);
  return [...done];
}
`,
  },
};
