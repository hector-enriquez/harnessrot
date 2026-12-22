// Every task must fail as given and pass with its reference solution.
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadTasks, createWorkspace, grade } from "./lib.mjs";
const results = await Promise.all((await loadTasks()).map(async (task) => {
  const dir = await createWorkspace(task);
  try {
    const before = await grade(task, dir);
    for (const [f, c] of Object.entries(task.solution)) await writeFile(path.join(dir, f), c);
    const after = await grade(task, dir);
    const ok = !before.passed && after.passed && after.outOfScope.length === 0;
    console.log(`${ok ? "ok  " : "BAD "} ${task.id}  as given ${before.hiddenPass}/${before.hiddenPass + before.hiddenFail}, solved ${after.hiddenPass}/${after.hiddenPass + after.hiddenFail}`);
    if (!ok) console.log(after.output);
    return ok;
  } finally { await rm(dir, { recursive: true, force: true }); }
}));
console.log(`${results.filter(Boolean).length}/${results.length} tasks valid`);
process.exitCode = results.every(Boolean) ? 0 : 1;
