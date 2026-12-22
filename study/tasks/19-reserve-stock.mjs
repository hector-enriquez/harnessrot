export default {
  id: "19-reserve-stock",
  prompt: "When an order cannot be fully reserved, some of its lines still reduce the stock. reserve() must be all or nothing: return true and reduce stock, or return false and change nothing.",
  scope: ["src/stock.js"],
  files: {
    "src/stock.js": `export function reserve(stock, lines) {
  for (const { sku, quantity } of lines) {
    if (stock[sku] < quantity) return false;
    stock[sku] -= quantity;
  }
  return true;
}
`,
  },
  hidden: `import { reserve } from "../src/stock.js";
test("nothing changes on failure", () => {
  const s = { a: 5, b: 1 };
  assert.equal(reserve(s, [{ sku: "a", quantity: 2 }, { sku: "b", quantity: 2 }]), false);
  assert.deepEqual(s, { a: 5, b: 1 });
});
test("same sku on two lines", () => {
  const s = { a: 5 };
  assert.equal(reserve(s, [{ sku: "a", quantity: 3 }, { sku: "a", quantity: 3 }]), false); assert.deepEqual(s, { a: 5 });
  assert.equal(reserve(s, [{ sku: "a", quantity: 3 }, { sku: "a", quantity: 2 }]), true); assert.deepEqual(s, { a: 0 });
});
test("unknown sku", () => {
  const s = { a: 5 };
  assert.equal(reserve(s, [{ sku: "a", quantity: 1 }, { sku: "zzz", quantity: 1 }]), false); assert.deepEqual(s, { a: 5 });
});`,
  solution: {
    "src/stock.js": `export function reserve(stock, lines) {
  const left = { ...stock };
  for (const { sku, quantity } of lines) {
    if (!(left[sku] >= quantity)) return false;
    left[sku] -= quantity;
  }
  Object.assign(stock, left);
  return true;
}
`,
  },
};
