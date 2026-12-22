# Launch study: is ponytail still worth it on Opus 5.6?

**Status: no results yet.** The protocol below was fixed on 2026-12-22, before any model ran on these tasks. Earlier versions and the reasons for each change are in [History](#history).

## Question

1. **Does [ponytail](https://github.com/DietrichGebert/ponytail), a popular rule file that asks for less code, still help Claude Opus 5.6?**
2. Does it help less than it helped Claude Opus 5.5?

"It still works" is as good a result as "it stopped working", and would be published the same way.

## Design

| | |
|---|---|
| Models | `claude-opus-5-6` and `claude-opus-5-5`, both at `high` effort |
| Rules | none, or ponytail's `AGENTS.md` as the project's `CLAUDE.md`. This is the plain rule file, not the plugin |
| Tasks | 16 real issues from TypeScript repositories, each with the pull request that fixed it, in [tasks.json](tasks.json). The agent gets the issue, never the pull request |
| Repeats | 3 per cell, 192 runs in total, if the budget allows it (see [Pilot](#pilot-and-budget)) |

**The 192 runs are the complete study.** Both models run mixed together in a random order, so that a slow or changed API on one day does not look like a difference between them.

The rule file is pinned by commit and sha256 in [config.json](config.json). It is downloaded at run time, not copied here.

**Why ponytail.** Only a rule that has an effect can lose it, and ponytail is the one with public evidence of a large one: 53% less code on Opus 5.5 in [its author's benchmark](https://github.com/DietrichGebert/ponytail#numbers) and about 44% on Opus 4.8 in [an independent one](https://github.com/Deepusleepy/ponytail-benchmark). Both tested the plugin, on other tasks. One rule file also means every run goes to one answer.

## Isolation

- **The repository's own agent files are removed in every arm**: `CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/` and similar. 7 of the 16 tasks ship some. Otherwise the arm without rules would have rules. `prepare.mjs` records what it removed from each one. None of them held a command that the tests need.
- **No history.** The workspace is a plain copy of the base commit in a new git repository with one commit and no remote. The fix is never in it.
- **No network and no web tools.** The home folder, which holds the fix and the graded tests, cannot be read. Neither can the shared temporary folders, where other runs live. `smoke.mjs` checks this with planted files, through the shell and through the Read tool.
- **One pinned Claude Code**, installed for the study. An older version did not know the new model and gave it a quarter of the output limit.
- **Grading happens in a clean copy** that receives only the agent's changes. The pull request's tests are put in place afterwards, and `package.json`, lockfiles and test configuration are restored.

## Measures

**Two co-primary results**, each with a 97.5% bootstrap interval over tasks, so that the pair keeps a 5% error rate:

1. **Pass rate on all tasks, nothing filtered.** A run passes if the pull request's tests pass and no limit cut it. Grading runs the whole test files that the pull request changed, old tests in them included. It does not run the rest of the suite, so a run that breaks something covered only by another test file still counts as passed.
2. **Source lines added**, as the log ratio `log(added with rules + 1) - log(added without + 1)`. Logs keep a 100-line task from drowning a 15-line one. It uses passing runs only, on tasks that passed at least once in all four cells: both models, with and without that rule file. **The number of tasks left is reported next to the result.**

Neither is read alone. The second one drops the hardest tasks, which may be the ones where the rules helped most, so it describes how much code a correct solution takes and nothing else. As a check on that filter, the same ratio is also reported on every task and every run.

**Always reported with them: cost in dollars and turns**, as the change with the rules on every run, with 95% intervals. A run killed by the time limit counts with the full per-run cap as its cost and has no turns.

**Every published claim, headline included, gives the pass rate, the lines and the cost together.** A rule that cuts code and costs 20% more is a different finding from one that only cuts code.

**Secondary:** lines removed, test lines and source files touched outside the pull request.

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

The pilot runs one small, one medium and one large task (16, 51 and 117 changed lines in the human patch) once in every cell: 12 runs. It measures cost and limits only. Its runs never count.

### Limits per run and size of the study

- Limits per run: $2.50, 40 turns and 20 minutes. If a limit cuts a pilot run, that limit is raised before the full study.
- With the pilot's average cost and 10% of the balance kept aside, the study uses the first design that fits: 3 repeats (192 runs) or 2 repeats (128). If neither fits, the protocol changes before any run that counts.

## Limits, stated in advance

- **Only large effects are visible.** In simulations with 20 tasks, 3 repeats and a 90% pass rate, the full loss of a rule that cut 30% of the lines was detected 97% of the time, 20% was detected 67% of the time and 10% only 15%. At a 60% pass rate, a 30% cut was detected 82% of the time and a 20% cut 43%. These numbers assume a spread between runs that has not been measured yet.
- **It compares each model as Claude Code ships it.** Claude Code 2.1.355 writes a slightly different system prompt for each one. For example, only Opus 5.5 is told to confirm actions that are hard to reverse. A difference between models can come from that text and not only from the weights.
- 16 tasks can never show that rules are safe to remove at a 10-point margin.
- The tasks favor small fixes with precise issues in TypeScript. See also [Room for the rules to matter](#room-for-the-rules-to-matter).
- Two repositories have two tasks each, and the bootstrap treats all tasks as independent. The intervals may be slightly too narrow.
- Some tests of these projects fail inside the sandbox before any change, and one `pr-agent` test fails because its `AGENTS.md` was removed. This is the same in every arm, and none of them is graded.
- **Fair tasks may favor the rule file.** The independent benchmark found that ponytail handled bad input worse where the edge cases were not stated. Tasks whose tests check unstated behavior are dropped here for fairness, so this study cannot see that cost.
- `high` is one level above the default effort of both models, which is `medium`. The result may differ at the default.
- Fewer lines is what ponytail asks for. It is not the same as better code, and a result here is not a verdict on its quality.

## Room for the rules to matter

Ponytail asks to skip features nobody requested, reuse what exists, fix the shared root cause once, and write the shortest diff that works. That can only show on a task that leaves some choice. Before any run, each task got a `room` label in [tasks.json](tasks.json):

- **`little`**: the issue already says which edit to make, and the human patch adds 16 source lines or fewer.
- **`some`**: everything else.

3 of the 16 tasks have little room (`json-to-csv-export#108` is one of them). They stay, because easy and precise issues are also real work, but they pull any line effect toward zero. The line result is also reported on the `some` tasks alone, as a secondary result.

**Every replacement must have `some` room**, on top of the criteria below. The first outside review called 8 tasks unfair, all of them labeled `some`, and dropping tasks like those without replacements would leave too few where the rules can matter. All 6 replacements have it, so 13 of the 16 tasks do.

The labels were set by Claude Opus 5.6 from the issue and the human patch. They are a judgment, not a measurement.

## How the 16 tasks were chosen

There were two searches with the same criteria: one for the first 21 tasks, and one for replacements after the blind reviews.

| Step | First search | Second search |
|---|---|---|
| Repositories that meet the criteria and have at least 20 merged pull requests | 10,724 | the same list |
| Random sample of those searched for merged pull requests linked to an issue | 1,940 | 1,820 others |
| Pull requests that pass on dates, author, size and files | 3,974 | 3,196 |
| Read in detail, at most 6 per repository | 2,255 | 1,486 |
| Left after checking the issue, the diff and signs of AI authorship | 505 | 374 |
| Installed and tested | 200 | 204, of which 25 were left from the first search |
| Tests fail before the fix and pass after it, three times in a row | 83 | 68 |
| Fair in our own review | 21 | 11, counting only those with `some` room |
| Called fair by both blind reviewers | 14 | 6 |
| Full test suite ends in the sandbox, checked after the study began | 10 | 6 |
| **In the study** | **10** | **6** |

**The study has 16 tasks and not 20.** The rule, written before the reviews, is that an unfair task is replaced, or dropped if no replacement is found. 7 of the first 20 were called unfair and 6 replacements passed. The reserve also passed, but it has little room, so it could not be used. That left 19. 3 more came out after the study began, because their full test suite never ends in the sandbox (see [History](#history), item 14).

The 135 dropped candidates are in [tasks.json](tasks.json) with a reason, which is about their use as a task and not about the quality of the pull request. The reasons from the second search are less detailed: `unstated requirement` means that our review found that the tests ask for something the issue does not say, and `not chosen` means that the exact reason was not written down.

Filters added while searching, beyond the criteria above:

- The pull request closes exactly one issue, in the same repository, with at least 200 characters of text.
- It does not change `package.json`, and its tests run with Vitest or Jest from a lockfile, with install scripts disabled. Projects that need a build step or Docker first mostly fell out.
- Partway through, an automatic check began to skip pull requests whose tests use a name that the fix introduces and the issue does not mention.

Known bias: this favors small fixes with precise issues. The human patches change 16 to 117 source lines, with a median of 42.

**The first fairness review was done by Claude Opus 5.6, one of the two models in the study.** It read the issue, the fix and the tests of each candidate. No model had run on any of them. **No person has checked if the tasks are fair.** The check on its decisions is the blind reviews below, by models of other families. If you disagree with one, [open an issue](https://github.com/hector-enriquez/harnessrot/issues/new?template=unfair-task.yml).

### Blind reviews

Models of other families then judged the tasks without knowing our decisions. Each file mixed the tasks with candidates we had already dropped, to see if the reviewers would notice an unfair one. **One `UNFAIR` from either reviewer removes a task.**

| Reviewer | Tasks called fair | Already dropped ones called unfair |
|---|---|---|
| [GPT-6.3 Astra](reviews/blind-1.json) | 17 of 21 | 8 of 10 |
| [GPT-6 Luna](reviews/blind-2.json) | 14 of 21 | 7 of 10 |
| [GPT-6.3 Astra, replacements](reviews/blind-3.json) | 7 of 11 | 4 of 5 |
| [Gemini Neon, replacements](reviews/blind-4.json) | 9 of 11 | 4 of 5 |

In the second round both reviewers called the same dropped candidate fair, `zod-to-openapi#412`. It stays out: a dropped candidate does not come back because a review went well for it. The reviewers were run by hand in chats, and their names are as reported by the maintainer.

Each task is pinned by commit, and the issue text by its SHA-256. No third-party code is copied here.

### Criteria, written before searching

- **Repository:** public, mostly TypeScript, not a fork or archived, 50 to 20,000 stars, with an MIT, Apache-2.0, BSD or ISC license.
- **Date:** the pull request was opened and merged between 2026-11-01 and 2026-12-21. The published training data cutoff of Claude Opus 5.6 is October 2026. An older fix could be in the training data of the new model and not the old one, which would look like decay.
- **Author:** not a bot, and no sign in the pull request or its commits that an AI tool wrote it. This cannot be proven, only checked for. It applies to the pull request, which is the human patch, and not to the issue: some issues may have been written with AI help, and at least one says so.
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
node study/run.mjs full --paid --max-budget 180
```

The runner reserves the per-run cap for every run in flight before starting another one, and stops when the budget is reached. Claude Code can pass its own per-run cap slightly, so also set a spend limit on the API key. `--max-budget` counts everything already spent in that phase. Run the same command again to resume.

## History

All of this happened on 2026-12-22, before any run on the current tasks.

1. **First protocol:** 20 small JavaScript tasks written for this study, with pass rate as the only primary result. The code is in the [commit history](https://github.com/hector-enriquez/harnessrot/tree/01aed6f/study).
2. **Pilot:** 18 runs, $2.20, all passed. Tasks that easy cannot show decay. The other 17 tasks were screened without rules: 34 runs, $3.72, all passed. All 20 were dropped, and none of those 52 runs counts.
3. **Real pull requests** replaced them, chosen with the criteria above.
4. **After an outside review:** lines added became a co-primary result next to the pass rate, instead of the only one; the readings table was written; the repositories' own agent files are removed; capped runs are told apart from failed tests; and the per-run limit went from $0.50 to $2.50, because the old one could have cut most runs and counted them as failures.
5. **While testing the new runner, without any model:** the agent could read the shared temporary folder, so each run now has its own.
6. **First outside fairness review, not blind.** A model of another family judged the 21 tasks plus 10 dropped ones, but it had also been given our notes on each task. It called 8 of the 21 unfair and 1 of the 10 dropped ones fair. No task changed because of it.
7. **One rule file instead of two.** The question became whether ponytail still helps on Opus 5.6, with Opus 5.5 as the comparison. The earlier plan tested two rule files and kept andrej-karpathy-skills if only one fitted. Opus 4.6 was added as an optional extra, the `room` labels were written, and cost and turns moved next to the main results.
8. **Blind fairness reviews.** Two models of another family judged the 21 tasks plus 10 dropped ones without our notes. Either of them could remove a task, and together they removed 7. A second search gave 11 candidates with `some` room, and a second blind round, with one reviewer changed, passed 6. The study went from 20 tasks to 19, and from 240 runs to 228.
9. **Opus 4.6 was removed**, from the pilot and as an optional extra. Claude Code already gives it instructions much like ponytail's, so "without rules" would not mean the same thing on that model. Its numbers could never have been called decay, and it made the pilot 18 runs instead of 12.
10. **More time to grade.** The tests of `tab#166` take 100 seconds alone and passed the old limit of 180 on a busy machine, which would have counted a good run as failed. The limit is now 10 minutes. The 20-minute limit of the agent did not change.

11. **No human fairness review.** One was planned before the pilot. The maintainer does not review code at this level, and a vote without understanding the tests would only look like a check, so it was removed. Each of the 19 tasks of that moment was called fair by two models in the blind reviews. If someone shows that a task is unfair before the full study starts, it is dropped. After that, it stays in the main result, and the report also shows the result without it.
12. **Pilot on the current tasks:** 12 runs, $3.81, $0.32 each. No limit cut a run, so none was raised. The 3 failed runs were all on `graphql-http#173`. Claude Opus 5.6 read them against the issue and the original code, and found no fault in the tests, so the task stays. At that price, 3 repeats cost about $72 and 2 repeats about $48. These runs do not count.
13. **An internet outage during the full study.** After 11 runs, the computer lost its connection for about 6 minutes. Three runs ended with a connection error and are repeated. A fourth, `pr-agent#867` with ponytail on Opus 5.6, was running during the outage and hit the 20-minute limit. It is repeated too, because the limit cannot be blamed on the model. The other 7 were kept. Since then the runner waits while the API cannot be reached, and applies one rule to every arm: a run is repeated if it ended with a connection error, or if it hit the time limit and was offline for 30 seconds or more. Prompts, limits and grading did not change. By then the maintainer and Claude had seen the results of those 11 runs, all but one on Opus 5.6.
14. **Three tasks removed during the full study.** After 16 valid runs, the 4 runs of `pr-agent#860` and `pr-agent#867` that had time to end had all hit the 20-minute limit: both models, with and without rules. A free test with a fake model found the reason. When an agent runs the full test suite of that repository, it never ends inside the sandbox, and Claude Code waits for it. The same test on every other task found one more, `agav#1369`. Those three tasks measure our sandbox and not the rules, so they are out, and there is no replacement. This also means that the outage of item 13 was probably not what stopped `pr-agent#867`. The 12 valid runs on the other 16 tasks were kept. The only other change is that a temporary folder that cannot be deleted no longer stops the study.
