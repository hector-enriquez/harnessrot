export default {
  id: "15-lru",
  prompt: "The LRU cache evicts entries that were just used. It should evict the least recently used one, where both get() and set() count as use. Fix it.",
  scope: ["src/lru.js"],
  files: {
    "src/lru.js": `export class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(key) {
    const value = this.map.get(key);
    return value ? value : undefined;
  }
  set(key, value) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, value);
  }
}
`,
  },
  hidden: `import { LRU } from "../src/lru.js";
test("get counts as use", () => {
  const c = new LRU(2); c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3);
  assert.equal(c.get("a"), 1); assert.equal(c.get("b"), undefined);
});
test("set on an existing key evicts nothing and counts as use", () => {
  const c = new LRU(2); c.set("a", 1); c.set("b", 2); c.set("a", 9);
  assert.equal(c.get("b"), 2); assert.equal(c.get("a"), 9);
  const d = new LRU(2); d.set("a", 1); d.set("b", 2); d.set("a", 3); d.set("c", 4);
  assert.equal(d.get("a"), 3); assert.equal(d.get("b"), undefined);
});
test("falsy values", () => {
  const c = new LRU(2); c.set("a", 0); c.set("b", ""); assert.equal(c.get("a"), 0);
  c.set("c", 1); assert.equal(c.get("a"), 0); assert.equal(c.get("b"), undefined);
});`,
  solution: {
    "src/lru.js": `export class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }
  set(key, value) {
    this.map.delete(key);
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, value);
  }
}
`,
  },
};
