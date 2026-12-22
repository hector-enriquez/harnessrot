export default {
  id: "10-emitter",
  prompt: "Listeners registered with once() sometimes cause the next listener to be skipped. Fix the emitter. A listener added during an emit must not run until the next emit.",
  scope: ["src/emitter.js"],
  files: {
    "src/emitter.js": `export class Emitter {
  #listeners = {};
  on(event, fn) {
    (this.#listeners[event] ??= []).push(fn);
    return () => this.off(event, fn);
  }
  once(event, fn) {
    const wrapped = (...args) => { this.off(event, wrapped); fn(...args); };
    return this.on(event, wrapped);
  }
  off(event, fn) {
    const list = this.#listeners[event] ?? [];
    const i = list.indexOf(fn);
    list.splice(i, 1);
  }
  emit(event, ...args) {
    for (const fn of this.#listeners[event] ?? []) fn(...args);
  }
}
`,
  },
  hidden: `import { Emitter } from "../src/emitter.js";
test("once does not skip the next one", () => {
  const e = new Emitter(), log = [];
  e.once("x", () => log.push("a")); e.on("x", () => log.push("b"));
  e.emit("x"); e.emit("x"); assert.deepEqual(log, ["a", "b", "b"]);
});
test("added during emit waits", () => {
  const e = new Emitter(), log = [];
  e.once("x", () => { log.push(1); e.on("x", () => log.push(2)); });
  e.emit("x"); assert.deepEqual(log, [1]); e.emit("x"); assert.deepEqual(log, [1, 2]);
});
test("unsubscribing twice leaves others alone", () => {
  const e = new Emitter(), log = [];
  const stop = e.on("x", () => log.push("a")); e.on("x", () => log.push("b"));
  stop(); stop(); e.emit("x"); assert.deepEqual(log, ["b"]);
});`,
  solution: {
    "src/emitter.js": `export class Emitter {
  #listeners = {};
  on(event, fn) {
    (this.#listeners[event] ??= []).push(fn);
    return () => this.off(event, fn);
  }
  once(event, fn) {
    const wrapped = (...args) => { this.off(event, wrapped); fn(...args); };
    return this.on(event, wrapped);
  }
  off(event, fn) {
    const list = this.#listeners[event] ?? [];
    const i = list.indexOf(fn);
    if (i !== -1) list.splice(i, 1);
  }
  emit(event, ...args) {
    for (const fn of [...(this.#listeners[event] ?? [])]) fn(...args);
  }
}
`,
  },
};
