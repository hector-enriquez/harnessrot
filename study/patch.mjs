// Keeps the code that a run wrote, as a patch over the base commit. The first round did not save it.
import path from "node:path";
import { cacheOf, clone, git, remove, tempDir } from "./lib.mjs";

/** Read through a git folder that the agent never touched, like the line counts. */
export async function patchOf(task, workspace) {
  const scratch = await tempDir("patch"), gitDir = path.join(scratch, "git");
  try {
    await clone(path.join(cacheOf(task), "git"), gitDir);
    const at = (...a) => git([`--git-dir=${gitDir}`, `--work-tree=${workspace}`, ...a], { cwd: workspace });
    await at("add", "-A", "--", ".", ":(exclude)CLAUDE.md");
    return await at("diff", "--cached", "--binary", "--full-index", "--no-renames", "--no-ext-diff", "--no-textconv", "HEAD");
  } finally { await remove(scratch); }
}
export const patchName = (key) => key.replace(/[^\w.-]+/g, "_") + ".patch";
