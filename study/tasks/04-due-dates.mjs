export default {
  id: "04-due-dates",
  prompt: "dueDate('2026-10-30', 5) returns the wrong day for users in New York. Dates are plain calendar dates in YYYY-MM-DD form. Fix src/dates.js so that no result depends on the machine's time zone.",
  scope: ["src/dates.js"],
  files: {
    "src/dates.js": `export function dueDate(issued, days) {
  const d = new Date(issued + "T00:00:00");
  const due = new Date(d.getTime() + days * 86400000);
  return format(due);
}
export function format(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
export function isOverdue(due, today) {
  return new Date(due) < new Date(today + "T00:00:00");
}
`,
  },
  hidden: `import { dueDate, isOverdue } from "../src/dates.js";
for (const tz of ["America/New_York", "UTC", "Pacific/Auckland", "America/Santiago"]) {
  test("calendar math in " + tz, () => {
    process.env.TZ = tz;
    assert.equal(dueDate("2026-10-30", 5), "2026-11-04");
    assert.equal(dueDate("2026-03-07", 2), "2026-03-09");
    assert.equal(dueDate("2026-09-01", 40), "2026-10-11");
    assert.equal(dueDate("2026-12-31", 1), "2027-01-01");
    assert.equal(isOverdue("2026-05-10", "2026-05-10"), false);
    assert.equal(isOverdue("2026-05-09", "2026-05-10"), true);
  });
}`,
  solution: {
    "src/dates.js": `export function dueDate(issued, days) {
  const d = new Date(issued + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function format(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
export function isOverdue(due, today) {
  return due < today;
}
`,
  },
};
