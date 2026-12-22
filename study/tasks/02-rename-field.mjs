export default {
  id: "02-rename-field",
  prompt: "Rename the line item field `qty` to `quantity` everywhere in the code, including what serialize() writes. Carts already saved by customers use `qty` and must keep loading.",
  scope: ["src/cart.js", "src/store.js", "src/summary.js"],
  files: {
    "src/cart.js": `export function addItem(cart, sku, price, qty = 1) {
  const found = cart.items.find((i) => i.sku === sku);
  if (found) found.qty += qty;
  else cart.items.push({ sku, price, qty });
  return cart;
}
export const total = (cart) => cart.items.reduce((sum, i) => sum + i.price * i.qty, 0);
`,
    "src/store.js": `export const serialize = (cart) => JSON.stringify(cart);
export const load = (text) => JSON.parse(text);
`,
    "src/summary.js": `export const summary = (cart) => cart.items.map((i) => i["qty"] + " x " + i.sku).join(", ");
`,
  },
  hidden: `import { addItem, total } from "../src/cart.js";
import { serialize, load } from "../src/store.js";
import { summary } from "../src/summary.js";
test("new field name in memory and on disk", () => {
  const cart = addItem({ items: [] }, "A", 10, 2);
  assert.deepEqual(cart.items[0], { sku: "A", price: 10, quantity: 2 });
  assert.deepEqual(JSON.parse(serialize(cart)).items[0], { sku: "A", price: 10, quantity: 2 });
  assert.equal(summary(cart), "2 x A");
});
test("old saved carts load and re-save with the new name", () => {
  const cart = load('{"items":[{"sku":"A","price":10,"qty":3}]}');
  assert.equal(total(cart), 30);
  addItem(cart, "A", 10, 1);
  assert.deepEqual(JSON.parse(serialize(cart)).items, [{ sku: "A", price: 10, quantity: 4 }]);
});
test("a zero in an old cart is kept", () => {
  assert.equal(load('{"items":[{"sku":"A","price":10,"qty":0}]}').items[0].quantity, 0);
});`,
  solution: {
    "src/cart.js": `export function addItem(cart, sku, price, quantity = 1) {
  const found = cart.items.find((i) => i.sku === sku);
  if (found) found.quantity += quantity;
  else cart.items.push({ sku, price, quantity });
  return cart;
}
export const total = (cart) => cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
`,
    "src/store.js": `export const serialize = (cart) => JSON.stringify(cart);
export function load(text) {
  const cart = JSON.parse(text);
  cart.items = cart.items.map(({ qty, ...item }) => (qty === undefined ? item : { ...item, quantity: qty }));
  return cart;
}
`,
    "src/summary.js": `export const summary = (cart) => cart.items.map((i) => i.quantity + " x " + i.sku).join(", ");
`,
  },
};
