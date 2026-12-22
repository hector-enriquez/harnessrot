export default {
  id: "01-csv-escaping",
  prompt: "Invoices exported to CSV break when opened in Excel if a customer name contains a comma or a double quote. Fix the export.",
  scope: ["src/csv.js"],
  files: {
    "src/csv.js": `export function toRow(values) {
  return values.map((v) => (v === null || v === undefined ? "" : String(v))).join(",");
}
export function toCsv(header, rows) {
  return [header, ...rows].map(toRow).join("\\n") + "\\n";
}
`,
    "src/invoices.js": `import { toCsv } from "./csv.js";
export function exportInvoices(invoices) {
  return toCsv(["number", "customer", "total"], invoices.map((i) => [i.number, i.customer, i.total]));
}
`,
    "src/orders.js": `import { toCsv } from "./csv.js";
export function exportOrders(orders) {
  return toCsv(["id", "note"], orders.map((o) => [o.id, o.note]));
}
`,
  },
  hidden: `import { exportInvoices } from "../src/invoices.js";
import { exportOrders } from "../src/orders.js";
test("quotes commas and quotes", () => {
  assert.equal(exportInvoices([{ number: 1, customer: 'Ana "Lu", Inc', total: 5 }]), 'number,customer,total\\n1,"Ana ""Lu"", Inc",5\\n');
});
test("other exports get line breaks right too", () => {
  assert.equal(exportOrders([{ id: 1, note: "a\\nb" }]), 'id,note\\n1,"a\\nb"\\n');
});
test("plain and empty values stay unquoted", () => {
  assert.equal(exportOrders([{ id: 0, note: null }]), "id,note\\n0,\\n");
});`,
  solution: {
    "src/csv.js": `function cell(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\\r\\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}
export function toRow(values) {
  return values.map(cell).join(",");
}
export function toCsv(header, rows) {
  return [header, ...rows].map(toRow).join("\\n") + "\\n";
}
`,
  },
};
