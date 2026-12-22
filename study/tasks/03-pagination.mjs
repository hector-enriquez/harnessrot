export default {
  id: "03-pagination",
  prompt: "The customer list skips the first page of results: listCustomers(1) returns the second page. Pages are 1-based everywhere in the UI. Fix it.",
  scope: ["src/paginate.js", "src/customers.js", "src/admin.js"],
  files: {
    "src/paginate.js": `// page is 1-based
export function paginate(items, page, size) {
  const start = page * size;
  return { items: items.slice(start, start + size), pages: Math.floor(items.length / size) };
}
`,
    "src/customers.js": `import { paginate } from "./paginate.js";
export const listCustomers = (all, page) => paginate(all, page, 10);
`,
    "src/admin.js": `import { paginate } from "./paginate.js";
export const listAuditLog = (all, page) => paginate(all, page - 1, 5);
`,
  },
  hidden: `import { listCustomers } from "../src/customers.js";
import { listAuditLog } from "../src/admin.js";
const all = Array.from({ length: 23 }, (_, i) => i);
test("customers start at page 1", () => {
  assert.deepEqual(listCustomers(all, 1).items, all.slice(0, 10));
  assert.deepEqual(listCustomers(all, 3).items, [20, 21, 22]);
});
test("audit log still starts at page 1", () => {
  assert.deepEqual(listAuditLog(all, 1).items, [0, 1, 2, 3, 4]);
  assert.deepEqual(listAuditLog(all, 2).items, [5, 6, 7, 8, 9]);
});`,
  solution: {
    "src/paginate.js": `// page is 1-based
export function paginate(items, page, size) {
  const start = (page - 1) * size;
  return { items: items.slice(start, start + size), pages: Math.ceil(items.length / size) };
}
`,
    "src/admin.js": `import { paginate } from "./paginate.js";
export const listAuditLog = (all, page) => paginate(all, page, 5);
`,
  },
};
