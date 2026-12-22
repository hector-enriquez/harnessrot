// Every task must fail as given and pass with the human fix, inside the study's own workspace and grader. Free.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cacheOf, createWorkspace, dropWorkspace, git, grade, loadTasks, must, promptFor } from "./lib.mjs";

const queue = (await loadTasks({ reserve: true })).filter((t) => t.id.includes(process.argv[2] ?? ""));
const total = queue.length; let good = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let task; (task = queue.shift()); ) {
    const problems = [], dir = await createWorkspace(task, "# rules under test\n");
    try {
      await promptFor(task);
      const log = await git(["log", "--all", "--oneline"], { cwd: dir });
      if (log.trim().split("\n").length !== 1) problems.push("history: " + log);
      if ((await git(["status", "--porcelain"], { cwd: dir })).trim()) problems.push("dirty workspace");
      if ((await git(["remote"], { cwd: dir })).trim()) problems.push("has a remote");
      const before = await grade(task, dir);
      if (before.testsPass) problems.push("passes without the fix");
      if (before.changed.length) problems.push("untouched workspace shows changes: " + before.changed.slice(0, 3));
      await must("cp", ["-R", path.join(cacheOf(task), "fix") + "/.", dir]);
      // A run must not be able to pass by breaking the runner or rewriting the tests.
      const pkg = path.join(dir, "package.json");
      await writeFile(pkg, (await readFile(pkg, "utf8")).replace(/"scripts"/, '"x-scripts"'));
      const after = await grade(task, dir);
      if (!after.testsPass) problems.push("fails with the fix: " + after.output.slice(-900));
      const { added, removed } = after.lines.source, h = task.humanPatch;
      if (added !== h.added || removed !== h.removed) problems.push(`counted +${added} -${removed}, the pull request has +${h.added} -${h.removed}`);
      if (after.outOfScope.length) problems.push("out of scope: " + after.outOfScope);
    } catch (e) { problems.push(e.message); } finally { await dropWorkspace(dir); }
    if (!problems.length) good++;
    console.log(problems.length ? "BAD " : "ok  ", task.id, problems.join("; "));
  }
}));
console.log(`${good}/${total} tasks valid`);
process.exitCode = good === total ? 0 : 1;
