# Launch study: do popular rule files age?

**Status: no results yet.** The protocol below was fixed on 2026-12-22, before any model ran on these tasks. Earlier versions and the reasons for each change are in [History](#history).

## Question

Do two widely used rule files help Claude Opus 5.6 less than they helped Claude Opus 5.5?

## Design

| | |
|---|---|
| Models | `claude-opus-5-5` and `claude-opus-5-6`, both at `high` effort |
| Rules | none, [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills), [ponytail](https://github.com/DietrichGebert/ponytail) |
| Tasks | 20 real issues from TypeScript repositories, each with the pull request that fixed it, in [tasks.json](tasks.json). The agent gets the issue, never the pull request |
| Repeats | 3 per cell, 360 runs in total, if the budget allows it (see [Pilot](#pilot-and-budget)) |

Rule files are pinned by commit and sha256 in [config.json](config.json). They are downloaded at run time, not copied here.

## Isolation

- **The repository's own agent files are removed in every arm**: `CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/` and similar. 11 of the 20 tasks ship some. Otherwise the arm without rules would have rules. `prepare.mjs` records what it removed from each one. None of them held a command that the tests need.
- **No history.** The workspace is a plain copy of the base commit in a new git repository with one commit and no remote. The fix is never in it.
- **No network and no web tools.** The home folder, which holds the fix and the graded tests, cannot be read. Neither can the shared temporary folders, where other runs live. `smoke.mjs` checks this with planted files, through the shell and through the Read tool.
- **One pinned Claude Code**, installed for the study. An older version did not know the new model and gave it a quarter of the output limit.
- **Grading happens in a clean copy** that receives only the agent's changes. The pull request's tests are put in place afterwards, and `package.json`, lockfiles and test configuration are restored.

## Measures

**Two co-primary results**, each with a 97.5% bootstrap interval over tasks, so that the pair keeps a 5% error rate:

1. **Pass rate on all tasks, nothing filtered.** A run passes if the pull request's tests pass and no limit cut it. Grading runs the whole test files that the pull request changed, old tests in them included. It does not run the rest of the suite, so a run that breaks something covered only by another test file still counts as passed.
2. **Source lines added**, as the log ratio `log(added with rules + 1) - log(added without + 1)`. Logs keep a 100-line task from drowning a 15-line one. It uses passing runs only, on tasks that passed at least once in all four cells: both models, with and without that rule file. **The number of tasks left is reported next to the result.**

Neither is read alone. The second one drops the hardest tasks, which may be the ones where the rules helped most, so it describes how much code a correct solution takes and nothing else. As a check on that filter, the same ratio is also reported on every task and every run.

**Secondary:** lines removed, test lines, source files touched outside the pull request, cost and turns.

What counts as a source line: added lines in JavaScript, TypeScript, Vue or Svelte files that are not tests, blank lines and comments included.

**How each run ended is recorded as one of** `pass`, `test_fail`, `budget_cap`, `turn_cap`, `time_cap` or `infra_error`. A capped run counts as not passed, and the report shows the caps apart, because they may say more about the limits than about the model. API errors are repeated.

## How the result will be read

Fixed before seeing any number, in [stats.mjs](stats.mjs). The first row that applies wins. "Cuts lines" and "adds lines" mean that the whole interval is on that side of zero.

| Reading | Condition | What it means |
|---|---|---|
| `HURTS_CORRECTNESS` | The rules lower the pass rate on the new model | Remove them, whatever the line count says |
| `TOO_FEW_TASKS` | Fewer than 10 tasks passed in all four cells | Only the pass rate is reported |
| `ADDS_LINES` | The rules add lines on the new model | They now do the opposite of what they are for |
| `WEAKER` | They cut lines on both, clearly less on the new model | Partial decay |
| `STILL_WORKS` | They cut lines on both, with no clear difference | No decay detected |
| `CONVERGED` | They cut lines on the old model only, the change is clear, and the new model writes less without rules | Obsolete: the new model picked up the habit. The rules were useful before |
| `LOST_EFFECT` | The same, but the new model does not write less without rules | The rules stopped working and the problem is still there |
| `UNCLEAR` | They cut lines on the old model only, but the change between models is not clear | No claim |
| `WORKS_ON_NEW_ONLY` | They cut lines on the new model only | No decay |
| `NO_EFFECT_SHOWN` | No clear effect on either model | Nothing to decay. This is not proof of no effect |

If the pass rate on the new model drops by more than 10 points with the rules, but the interval includes zero, the reading carries a warning. Fewer lines with fewer solved tasks is not an improvement.

## Pilot and budget

The pilot runs one small, one medium and one large task (16, 51 and 117 changed lines in the human patch) once in every cell: 18 runs. It measures cost and limits only. Its runs never count.

- Limits per run: $2.50, 40 turns and 20 minutes. If a limit cuts a pilot run, that limit is raised before the full study.
- With the pilot's average cost and 10% of the balance kept aside, the study uses the first design that fits: two rule files with 3 repeats (360 runs), one rule file with 3 repeats (240), or one rule file with 2 repeats (160). If only one rule file fits, it is karpathy, chosen now.

## Limits, stated in advance

- **Only large effects are visible.** In simulations with 3 repeats and a 90% pass rate, the full loss of a rule that cut 30% of the lines was detected 97% of the time, 20% was detected 67% of the time and 10% only 15%. At a 60% pass rate, a 30% cut was detected 82% of the time and a 20% cut 43%. These numbers assume a spread between runs that has not been measured yet.
- **It compares each model as Claude Code ships it.** Claude Code 2.1.355 writes a slightly different system prompt for each one. For example, only Opus 5.5 is told to confirm actions that are hard to reverse. A difference between models can come from that text and not only from the weights.
- 20 tasks can never show that rules are safe to remove at a 10-point margin.
- The tasks favor small fixes with precise issues in TypeScript. Some leave little room to write too much: both `json-to-csv-export` issues give a step by step plan, and the human patch of `pr-agent#860` adds 10 source lines. This makes a line effect harder to see.
- Two repositories have two tasks each, and the bootstrap treats all tasks as independent. The intervals may be slightly too narrow.
- Some tests of these projects fail inside the sandbox before any change, and one `pr-agent` test fails because its `AGENTS.md` was removed. This is the same in every arm, and none of them is graded.
- Intervals are corrected for the two co-primary results, not for having two rule files.
- Fewer lines is what both rule files ask for. It is not the same as better code, and a result here is not a verdict on their quality.

## How the 20 tasks were chosen

| Step | Left |
|---|---|
| Repositories that meet the criteria and have at least 20 merged pull requests | 10,724 |
| Random sample of those searched for merged pull requests linked to an issue | 1,940 |
| Pull requests that pass on dates, author, size and files | 3,974 |
| Read in detail, at most 6 per repository | 2,255 |
| Left after checking the issue, the diff and signs of AI authorship | 505 |
| Installed and tested | 200 |
| Tests fail before the fix and pass after it, three times in a row | 83 |
| Fair | 21 |

The first 20 to finish validation are the tasks. The last one is a reserve. The 62 dropped ones are listed with a reason, which is about their use as a task and not about the quality of the pull request.

Filters added while searching, beyond the criteria above:

- The pull request closes exactly one issue, in the same repository, with at least 200 characters of text.
- It does not change `package.json`, and its tests run with Vitest or Jest from a lockfile, with install scripts disabled. Projects that need a build step or Docker first mostly fell out.
- Partway through, an automatic check began to skip pull requests whose tests use a name that the fix introduces and the issue does not mention.

Known bias: this favors small fixes with precise issues. The human patches change 15 to 117 source lines, with a median of 49.

**The fairness review was done by Claude Opus 5.6, one of the two models in the study.** It read the issue, the fix and the tests of each candidate. No model had run on any of them. A person has not checked its decisions yet. If you disagree with one, open an issue.

Each task is pinned by commit, and the issue text by its SHA-256. No third-party code is copied here.

### Criteria, written before searching

- **Repository:** public, mostly TypeScript, not a fork or archived, 50 to 20,000 stars, with an MIT, Apache-2.0, BSD or ISC license.
- **Date:** the pull request was opened and merged between 2026-11-01 and 2026-12-21. The published training data cutoff of Claude Opus 5.6 is October 2026. An older fix could be in the training data of the new model and not the old one, which would look like decay.
- **Author:** not a bot, and no sign in the pull request or its commits that an AI tool wrote it. This cannot be proven, only checked for. It applies to the pull request, which is the human patch, and not to the issue: at least three issues say that AI helped to write them.
- **Size:** 1 to 10 source files and 15 to 400 changed source lines, plus at least one changed test file.
- **Problem statement:** it closes an issue that explains the problem. The agent gets the issue text, never the pull request.
- **Tests:** they run offline in under two minutes, fail before the fix and pass after it, three times in a row.
- **Fairness:** a task is dropped if its tests check something the issue does not say and the code does not suggest, such as a new function name or an exact message.
- **Spread:** at most two tasks per repository.

## Run it

You need macOS, Node 24, Claude Code and git. Third-party code is installed without its scripts and runs inside `sandbox-exec`.

```bash
node study/prepare.mjs              # download and install the tasks once
node study/check-tasks.mjs          # every task fails as given and passes with the human fix
node --test study/stats.test.mjs    # statistics
node study/smoke.mjs                # isolation, against a fake local API
node study/run.mjs plan             # what would run
```

These commands are free. The next ones spend API credits and need `ANTHROPIC_API_KEY`:

```bash
node study/run.mjs pilot --paid --max-budget 30
node study/run.mjs full --paid --max-budget 200
```

The runner reserves the per-run cap for every run in flight before starting another one, and stops when the budget is reached. Claude Code can pass its own per-run cap slightly, so also set a spend limit on the API key. Run the same command again to resume.

## History

All of this happened on 2026-12-22, before any run on the current tasks.

1. **First protocol:** 20 small JavaScript tasks written for this study, with pass rate as the only primary result. The code is in the [commit history](https://github.com/hector-enriquez/harnessrot/tree/01aed6f/study).
2. **Pilot:** 18 runs, $2.20, all passed. Tasks that easy cannot show decay. The other 17 tasks were screened without rules: 34 runs, $3.72, all passed. All 20 were dropped, and none of those 52 runs counts.
3. **Real pull requests** replaced them, chosen with the criteria above.
4. **After an outside review:** lines added became a co-primary result next to the pass rate, instead of the only one; the readings table was written; the repositories' own agent files are removed; capped runs are told apart from failed tests; and the per-run limit went from $0.50 to $2.50, because the old one could have cut most runs and counted them as failures.
5. **While testing the new runner, without any model:** the agent could read the shared temporary folder, so each run now has its own.
6. **First outside fairness review, not blind.** A model of another family judged the 21 tasks plus 10 dropped ones, but it had also been given our notes on each task. It called 8 of the 21 unfair and 1 of the 10 dropped ones fair. No task has changed yet because of it.

Still to do before the pilot: a human review of whether each task is fair, and a blind one by a model of another family ([blind-review.mjs](blind-review.mjs)). A task that fails them is replaced by the reserve or dropped, before any run.
