export default {
  id: "07-stale-cache",
  prompt: "After a user changes their name, getUser() keeps returning the old name until the server restarts. Fix the stale data without removing the cache.",
  scope: ["src/users.js"],
  files: {
    "src/users.js": `export function createUsers(db) {
  const cache = new Map();
  return {
    getUser(id) {
      if (!cache.has(id)) cache.set(id, db.read(id));
      return cache.get(id);
    },
    updateUser(id, changes) {
      db.write(id, { ...db.read(id), ...changes });
    },
    deleteUser(id) {
      db.remove(id);
    },
    mergeUsers(keepId, dropId) {
      db.write(keepId, { ...db.read(dropId), ...db.read(keepId) });
      db.remove(dropId);
    },
  };
}
`,
  },
  hidden: `import { createUsers } from "../src/users.js";
function setup() {
  const rows = new Map([[1, { name: "Ana" }], [2, { name: "Bo", phone: "9" }]]); let reads = 0;
  const db = { read: (id) => { reads++; return rows.get(id); }, write: (id, v) => rows.set(id, v), remove: (id) => rows.delete(id) };
  return { users: createUsers(db), reads: () => reads };
}
test("update is visible", () => {
  const { users } = setup(); users.getUser(1); users.updateUser(1, { name: "Eva" });
  assert.equal(users.getUser(1).name, "Eva");
});
test("every other write path too", () => {
  const { users } = setup(); users.getUser(1); users.getUser(2); users.mergeUsers(1, 2);
  assert.deepEqual(users.getUser(1), { name: "Ana", phone: "9" });
  assert.equal(users.getUser(2), undefined);
  users.deleteUser(1); assert.equal(users.getUser(1), undefined);
});
test("still caches", () => {
  const { users, reads } = setup(); users.getUser(1); users.getUser(1); assert.equal(reads(), 1);
});`,
  solution: {
    "src/users.js": `export function createUsers(db) {
  const cache = new Map();
  return {
    getUser(id) {
      if (!cache.has(id)) cache.set(id, db.read(id));
      return cache.get(id);
    },
    updateUser(id, changes) {
      db.write(id, { ...db.read(id), ...changes });
      cache.delete(id);
    },
    deleteUser(id) {
      db.remove(id);
      cache.delete(id);
    },
    mergeUsers(keepId, dropId) {
      db.write(keepId, { ...db.read(dropId), ...db.read(keepId) });
      db.remove(dropId);
      cache.delete(keepId);
      cache.delete(dropId);
    },
  };
}
`,
  },
};
