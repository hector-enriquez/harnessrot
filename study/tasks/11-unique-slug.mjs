export default {
  id: "11-unique-slug",
  prompt: "Two articles with the same title overwrite each other because they get the same slug. Make publish() store the second one as `title-2`, the third as `title-3`, and so on, always using the lowest free number. Publishing must never replace an existing article. Titles with accents should keep their letters (\"Año\" becomes \"ano\").",
  scope: ["src/articles.js", "src/slug.js"],
  files: {
    "src/slug.js": `export const slugify = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
`,
    "src/articles.js": `import { slugify } from "./slug.js";
export function publish(articles, title, body) {
  const slug = slugify(title);
  articles.set(slug, { title, body });
  return slug;
}
`,
  },
  hidden: `import { publish } from "../src/articles.js";
test("numbers duplicates", () => {
  const a = new Map();
  assert.deepEqual([1, 2, 3].map((n) => publish(a, "Hello World", n)), ["hello-world", "hello-world-2", "hello-world-3"]);
  assert.equal(a.get("hello-world").body, 1);
});
test("does not replace a title that already looks numbered", () => {
  const a = new Map();
  publish(a, "Part 2", "x"); publish(a, "Part", "y");
  assert.equal(publish(a, "Part", "z"), "part-3"); assert.equal(a.get("part-2").body, "x");
});
test("accents", () => assert.equal(publish(new Map(), "Año", ""), "ano"));`,
  solution: {
    "src/slug.js": `export const slugify = (title) =>
  title.normalize("NFD").replace(/\\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
`,
    "src/articles.js": `import { slugify } from "./slug.js";
export function publish(articles, title, body) {
  const base = slugify(title);
  let slug = base;
  for (let n = 2; articles.has(slug); n++) slug = base + "-" + n;
  articles.set(slug, { title, body });
  return slug;
}
`,
  },
};
