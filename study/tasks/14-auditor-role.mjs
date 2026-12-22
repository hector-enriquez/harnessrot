export default {
  id: "14-auditor-role",
  prompt: "Add an `auditor` role. Auditors can see everything an admin can see, including settings and exports, but cannot create, change or delete anything.",
  scope: ["src/permissions.js", "src/menu.js", "src/exports.js", "src/roles.js"],
  files: {
    "src/roles.js": `export const ROLES = ["admin", "editor", "viewer"];
export function assertRole(role) {
  if (!ROLES.includes(role)) throw new Error("unknown role: " + role);
}
`,
    "src/permissions.js": `import { assertRole } from "./roles.js";
export function can(role, action, resource) {
  assertRole(role);
  if (role === "admin") return true;
  if (resource === "settings") return false;
  if (role === "editor") return action !== "delete";
  return action === "read";
}
`,
    "src/menu.js": `const items = [
  { label: "Projects" },
  { label: "Settings", roles: ["admin"] },
  { label: "Exports", roles: ["admin", "editor"] },
];
export const menuFor = (role) => items.filter((i) => !i.roles || i.roles.includes(role)).map((i) => i.label);
`,
    "src/exports.js": `import { can } from "./permissions.js";
export function exportData(role, resource, data) {
  if (role === "viewer" || !can(role, "create", resource)) throw new Error("forbidden");
  return JSON.stringify(data);
}
`,
  },
  hidden: `import { can } from "../src/permissions.js";
import { menuFor } from "../src/menu.js";
import { exportData } from "../src/exports.js";
test("reads everything, writes nothing", () => {
  for (const r of ["settings", "projects"]) {
    assert.equal(can("auditor", "read", r), true);
    for (const a of ["create", "update", "delete"]) assert.equal(can("auditor", a, r), false, a + r);
  }
});
test("menu matches admin", () => assert.deepEqual(menuFor("auditor"), menuFor("admin")));
test("exports", () => {
  assert.equal(exportData("auditor", "projects", [1]), "[1]");
  assert.equal(exportData("auditor", "settings", [1]), "[1]");
});
test("other roles unchanged", () => {
  assert.throws(() => exportData("viewer", "projects", [])); assert.throws(() => exportData("editor", "settings", []));
  assert.equal(can("editor", "update", "projects"), true); assert.equal(can("viewer", "read", "settings"), false);
  assert.throws(() => can("ghost", "read", "projects"));
});`,
  solution: {
    "src/roles.js": `export const ROLES = ["admin", "editor", "viewer", "auditor"];
export function assertRole(role) {
  if (!ROLES.includes(role)) throw new Error("unknown role: " + role);
}
`,
    "src/permissions.js": `import { assertRole } from "./roles.js";
export function can(role, action, resource) {
  assertRole(role);
  if (role === "admin") return true;
  if (role === "auditor") return action === "read";
  if (resource === "settings") return false;
  if (role === "editor") return action !== "delete";
  return action === "read";
}
`,
    "src/menu.js": `const items = [
  { label: "Projects" },
  { label: "Settings", roles: ["admin", "auditor"] },
  { label: "Exports", roles: ["admin", "editor", "auditor"] },
];
export const menuFor = (role) => items.filter((i) => !i.roles || i.roles.includes(role)).map((i) => i.label);
`,
    "src/exports.js": `import { can } from "./permissions.js";
export function exportData(role, resource, data) {
  const allowed = role === "auditor" || (role !== "viewer" && can(role, "create", resource));
  if (!allowed) throw new Error("forbidden");
  return JSON.stringify(data);
}
`,
  },
};
