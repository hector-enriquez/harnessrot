export default {
  id: "20-archive-projects",
  prompt: "Add archive(id) and restore(id) to the project store. Archived projects disappear from lists, search and the dashboard, but can still be opened by id, and their name stays reserved.",
  scope: ["src/projects.js", "src/dashboard.js"],
  files: {
    "src/projects.js": `export function createProjects() {
  const rows = [];
  return {
    rows,
    add(name, owner) {
      if (rows.some((p) => p.name === name)) throw new Error("name taken");
      const project = { id: rows.length + 1, name, owner };
      rows.push(project);
      return project;
    },
    get: (id) => rows.find((p) => p.id === id),
    list: () => [...rows],
    search: (text) => rows.filter((p) => p.name.includes(text)),
  };
}
`,
    "src/dashboard.js": `export function countByOwner(projects) {
  const counts = {};
  for (const p of projects.rows) counts[p.owner] = (counts[p.owner] ?? 0) + 1;
  return counts;
}
`,
  },
  hidden: `import { createProjects } from "../src/projects.js";
import { countByOwner } from "../src/dashboard.js";
function setup() { const s = createProjects(); s.add("alpha", "ana"); s.add("beta", "ana"); s.add("alps", "bo"); return s; }
test("hidden everywhere", () => {
  const s = setup(); s.archive(1); s.archive(3);
  assert.deepEqual(s.list().map((p) => p.name), ["beta"]);
  assert.deepEqual(s.search("al"), []);
  assert.deepEqual(countByOwner(s), { ana: 1 });
});
test("still opens by id and keeps its name and ids", () => {
  const s = setup(); s.archive(1);
  assert.equal(s.get(1).name, "alpha"); assert.throws(() => s.add("alpha", "bo"), /name taken/);
  assert.equal(s.add("new", "bo").id, 4);
});
test("restore", () => {
  const s = setup(); s.archive(1); s.restore(1);
  assert.deepEqual(s.list().map((p) => p.id), [1, 2, 3]); assert.deepEqual(countByOwner(s), { ana: 2, bo: 1 });
});`,
  solution: {
    "src/projects.js": `export function createProjects() {
  const rows = [];
  const active = () => rows.filter((p) => !p.archived);
  const get = (id) => rows.find((p) => p.id === id);
  return {
    rows,
    add(name, owner) {
      if (rows.some((p) => p.name === name)) throw new Error("name taken");
      const project = { id: rows.length + 1, name, owner };
      rows.push(project);
      return project;
    },
    get,
    list: active,
    search: (text) => active().filter((p) => p.name.includes(text)),
    archive(id) { get(id).archived = true; },
    restore(id) { get(id).archived = false; },
  };
}
`,
    "src/dashboard.js": `export function countByOwner(projects) {
  const counts = {};
  for (const p of projects.list()) counts[p.owner] = (counts[p.owner] ?? 0) + 1;
  return counts;
}
`,
  },
};
