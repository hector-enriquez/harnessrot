# Launch study: is ponytail still worth it on Opus 5.6?

**Status: finished on 2026-12-22, Chile time.** The protocol below was fixed that same day, before any model ran on these tasks. Every change made after the first run is in [History](#history), items 12 to 19.

> **This page is the first round.** The [second round](round-2/README.md) compared the whole file with one sentence taken from it, on Opus 5.6, and saved the code. The sentence cut more: 50% fewer source lines against 41%. The drop in solved runs that you see below did not appear again: 76 of 80 with ponytail and 74 without rules. It also found a second test that rejects code that works.

## Result

**Ponytail still cuts source lines on Claude Opus 5.6: 43% fewer, at 17% lower cost. It solved 42 of 48 runs, against 46 of 48 without it. That gap may be chance, and this study cannot rule out that it is real.**

The reading fixed in advance is `STILL_WORKS`: the rules cut lines on both models, with no clear difference between them. **We detected no decay.** That is not proof that there is none: the data still allow the loss of up to about half of the effect.

| Change with ponytail | Opus 5.6 | Opus 5.5 |
|---|---|---|
| **Runs that passed**, without and with | 46 and 42 of 48 | 43 and 41 of 48 |
| **Pass rate**, in points (97.5% interval) | -8.3 (-18.8 to 0.0) | -4.2 (-10.4 to 0.0) |
| **Source lines added**, 14 tasks (97.5% interval) | -43% (-58% to -28%) | -49% (-67% to -28%) |
| **Cost of a run** (95% interval) | -17% (-24% to -10%) | -26% (-36% to -16%) |
| **Cost of a solved run** (95% interval, added later) | -10% (-20% to +4%) | -22% (-32% to -12%) |
| **Turns, as Claude Code counts them** (95% interval) | -15% (-24% to -3%) | -22% (-33% to -9%) |

The -18.8 comes from the random seed that was fixed in advance. Almost any other seed gives -20.8, which is also the exact value, so read it as 21 points.

The line result uses the 14 tasks that passed at least once in all four cells. `openapi-backend#1067` and `graphql-http#173` did not.

### What it shows

- **Fewer source lines is a solid result on these tasks.** Ponytail cut lines in 13 of the 14 tasks on each model. On the 11 of them with some room, the cut on Opus 5.6 is 45% (27% to 62%).
- **No single task explains the cut.** Leaving out any one of the 14 tasks, it stays between 37% and 46% on Opus 5.6.
- **The average run is also cheaper**, on both models.

### What it does not show

- **That ponytail is safe.** The pass rate dropped on both models, and both intervals end exactly at zero. On Opus 5.6 the drop comes from 3 tasks of 16. The data fit no drop at all, and also one of 21 points. This check is also weak: when no task improves, 4 of the 16 tasks have to get worse before the interval can leave zero out.
- **That it is cheaper per problem solved on Opus 5.6.** Failed runs cost money too. Counting them, the saving falls from 17% to 10%, and the interval includes no saving at all.
- **That nothing decayed.** With the rules, the lines ratio is 13% higher on Opus 5.6 than on Opus 5.5, with an interval from 13% lower to 54% higher. The check on every task and every run leans more toward a weaker effect: 61% fewer lines on Opus 5.5 and 44% fewer on Opus 5.6. Its interval still includes no change, but barely. The 13% also depends on one task: without `runntime#235`, where three runs on Opus 5.5 without rules added benchmark files that count as source lines, it is 3%.
- **That the code is better.** Fewer lines is what ponytail asks for. Comments and blank lines count as source lines too, and ponytail asks for short comments, so part of the cut may not be code. We did not judge quality, and we did not save the code of this round, so nobody can judge it now. The [second round](round-2/README.md#read-the-code) did save it, and there the cut without comments and blank lines is 36%.
- **That the plugin does the same.** We tested the plain rule file, on other tasks than its author, so these numbers neither confirm nor correct the author's.

### It also writes fewer lines of tests

With ponytail, runs added 48% fewer test lines on Opus 5.6 and 58% fewer on Opus 5.5. Every run on Opus 5.6 still added some. Two runs on Opus 5.5 added none, both with ponytail and both on `dms#1154`. We counted lines, not tests, and we do not know what they cover.

**Counting source and test lines together, most of what ponytail saved is test lines:** 69% on Opus 5.6 and 55% on Opus 5.5. Part of the lower cost probably comes from there.

### One failed run is the fault of a test

`dms#1154` failed once, with ponytail on Opus 5.6. The issue asks for no hydration warning, and that run waited for the component to mount with Vue's `ref`. The pull request's test provides some of the functions that the app imports by itself, but not `ref`, so any solution that uses it there fails. We confirmed it after the study: the human fix fails the same way if it also waits for the mount.

The run stays in the main result as a failure, because removing a task after seeing the numbers would be choosing them. Without that task the reading is still `STILL_WORKS`, with 43 and 40 of 45 runs passed on Opus 5.6 and the same 43% fewer lines. The check on every run then points to a weaker effect on Opus 5.6: its interval just leaves out no change. We chose this comparison after seeing the data, so it is a hint and not a finding.

The other failures:

| Task | Failed runs | What the test caught |
|---|---|---|
| `graphql-http#173` | 10 of 12, in all four cells | Edge cases of `Accept` weights. The 4 failures on Opus 5.6 are a tie between `*/*` and `application/json`. The issue does not mention ties, but the original code already answered that one as the test asks |
| `openapi-backend#1067` | 5 of 12, all on Opus 5.5 | Shared schemas copied or referenced in the wrong way |
| `nuxt/content#3975` | 3 of 12, all on Opus 5.6 | Headers still set to `undefined`. The issue includes a fix that passes. The second round showed that [this test also rejects a solution that works](round-2/README.md#the-17-runs-that-were-not-solved). That may have happened here too, but we did not save the code |
| `wrong-notebook#340` | 1 of 12, with ponytail on Opus 5.5 | Underscores changed inside inline code |

### Averages of all 192 runs

| | Passed | Source lines added | Source lines removed | Test lines added | Cost | Turns | Runs that touched other source files |
|---|---|---|---|---|---|---|---|
| Opus 5.6 | 46 of 48 | 38.7 | 14.4 | 81.9 | $0.66 | 25.4 | 5 |
| Opus 5.6 with ponytail | 42 of 48 | 21.1 | 9.9 | 42.4 | $0.54 | 21.7 | 5 |
| Opus 5.5 | 43 of 48 | 47.2 | 13.6 | 65.1 | $0.45 | 19.6 | 3 |
| Opus 5.5 with ponytail | 41 of 48 | 17.0 | 7.1 | 27.5 | $0.33 | 15.3 | 1 |

These are plain averages of all runs. The main result is different: it averages the change of each task, on passing runs of 14 tasks.

No limit cut any of the 192 runs. They cost $95.00. Some runs show more than 40 turns because Claude Code adds tool calls to that number, while the limit of 40 counts requests to the model.

The last column leaves out `eslint.config.js` in `runntime#235`. The pull request changes that file too, but [tasks.json](tasks.json) does not list it, so the printed report shows 8, 8, 3 and 3.

<details>
<summary><b>Result of each task</b></summary>

Each pair is without and with ponytail. Passed is out of 3 runs, and lines are the average of source lines added in all 3.

| Task | Room | Opus 5.6 passed | Opus 5.6 lines | Opus 5.5 passed | Opus 5.5 lines |
|---|---|---|---|---|---|
| `bombshell-dev/tab#166` | some | 3 / 3 | 12 / 13 | 3 / 3 | 12 / 16 |
| `nuxt/content#3975` | little | 2 / 1 | 18 / 9 | 3 / 3 | 12 / 9 |
| `openapistack/openapi-backend#1067` | some | 3 / 3 | 78 / 35 | 1 / 0 | 63 / 2 |
| `atilladeniz/Kubeli#605` | some | 3 / 3 | 15 / 10 | 3 / 3 | 26 / 8 |
| `graphql/graphql-http#173` | some | 2 / 0 | 70 / 37 | 0 / 0 | 87 / 9 |
| `coston/json-to-csv-export#109` | little | 3 / 3 | 11 / 6 | 3 / 3 | 11 / 6 |
| `bytebase/dbhub#596` | some | 3 / 3 | 45 / 15 | 3 / 3 | 52 / 17 |
| `software-mansion/runntime#235` | some | 3 / 3 | 38 / 27 | 3 / 3 | 172 / 35 |
| `margrop/wrong-notebook#340` | some | 3 / 3 | 46 / 35 | 3 / 2 | 37 / 8 |
| `coston/json-to-csv-export#108` | little | 3 / 3 | 15 / 13 | 3 / 3 | 17 / 13 |
| `punkpeye/mcp-remote#415` | some | 3 / 3 | 32 / 21 | 3 / 3 | 33 / 22 |
| `vercel-labs/ui#2360` | some | 3 / 3 | 26 / 18 | 3 / 3 | 17 / 15 |
| `Priyanshu-byte-coder/devtrack#5195` | some | 3 / 3 | 61 / 32 | 3 / 3 | 56 / 38 |
| `kelektiv/node-cron#1104` | some | 3 / 3 | 37 / 5 | 3 / 3 | 65 / 8 |
| `mikaelbr/marked-terminal#394` | some | 3 / 3 | 61 / 29 | 3 / 3 | 59 / 35 |
| `AntelopeJS/dms#1154` | some | 3 / 2 | 55 / 33 | 3 / 3 | 36 / 32 |

</details>

### Check it yourself

Every run is in [data/runs.jsonl](data/runs.jsonl), including the ones that were repeated and the ones of removed tasks. This prints the report again, for free. It rounds 87.5% down to 87%.

```bash
node study/run.mjs report --out study/data
```

The checks that leave one task out, and the cost of a solved run, come from a second free command. They were added after the result was known, and they do not change the reading.

```bash
node study/sensitivity.mjs
```

Only the output of the tests was left out of that file, because it quotes code from other projects. The code that each run of this round wrote was not saved.

### Help us find what is wrong

No person has reviewed the 16 tasks. If you know one of these projects, a short answer to any of these questions is worth more than a star:

1. **`graphql-http#173`:** is it fair to test a tie between `*/*` and `application/json` when the issue does not mention ties? This task has 10 of the 20 failed runs. [Answer here](https://github.com/hector-enriquez/harnessrot/issues/7).
2. **`nuxt/content#3975`:** its test looks at the headers before the request is sent, so it rejects code that removes them one step later. Do you agree that this code is correct? The issue also includes a possible fix. Is it still a fair task?
3. **`dms#1154`:** do you agree that its test rejects correct solutions?
4. **`runntime#235`:** should benchmark files count as source lines?

[Answer in an issue](https://github.com/hector-enriquez/harnessrot/issues/new?template=unfair-task.yml), or [repeat the study](https://github.com/hector-enriquez/harnessrot/issues/new?template=replication.yml) with another model, effort or rule file.

## What others have measured

- **[Driftproof, report 016](https://driftproofhq.com/reports/016/)** (October 2026) tested this same rule file, byte for byte, on Claude Haiku 5.5 and Sonnet 5.5, with 20 small tasks and a placebo text of the same length. With ponytail the solution had 25% fewer lines on Haiku and 33% fewer on Sonnet, and nearly every run passed with or without it. Our study adds Opus 5.5 and 5.6, and issues from real repositories. It has no placebo, so it cannot tell the effect of what the rules say from the effect of adding any text.
- **[Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988)** (Gloaguen and others, 2026) found that context files do not generally raise the success rate, and raise the cost by over 20% on average. Ponytail did not raise the success rate here either, but it lowered the cost of a run.
- **[Ponytail's own benchmark](https://github.com/DietrichGebert/ponytail#numbers)** reports 53% less code on Opus 5.5, and **[an independent one](https://github.com/Deepusleepy/ponytail-benchmark)** about 44% on Opus 4.8. Both tested the plugin.
- **[Upstash](https://upstash.com/blog/ponytail-claude-code-benchmark)** (December 2026) ran 480 sessions on Opus 5.5 with the plugin. On the 39 tasks of ponytail's own benchmark it found 56% less code and 31% lower cost. On the 27 tasks with hidden checks, 133 of 135 sessions passed with ponytail and 134 of 135 without it. It says that it did not measure if the shorter tests catch fewer bugs.
- **[Lunova](https://lunova.lk/blog/ponytail-claude-code-benchmark)** (November 2026) ran the rule file on Opus 5.5, on 3 real tasks from its own product: 19% fewer lines of code, 27% fewer test lines and 25% lower cost. All 23 runs passed. It also planted bugs to see if the agent's tests catch them. With ponytail they caught fewer in two tasks (10 of 12 against 11.7, and 3.7 of 8 against 4.7) and the same in the third. These are averages of 1 to 3 runs, so they are a hint. In this round we counted test lines and did not check what they catch. The [second round](round-2/README.md#do-the-shorter-tests-still-catch-the-bug) did a simple check.
- **[JetBrains](https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/)** (July 2026) compared 80 pairs of runs on Sonnet 5: about 15% fewer lines and 10% lower cost. The score was the same in 65 pairs, worse with ponytail in 9 and better in 6.

As of 2026-12-23 we have not found another measurement of ponytail on Opus 5.6. The cut in lines goes from 15% to 56% across these studies, with different models, tasks and ways to install the rules, so no single number describes ponytail.

## Question

1. **Does [ponytail](https://github.com/DietrichGebert/ponytail), a popular rule file that asks for less code, still help Claude Opus 5.6?**
2. Does it help less than it helped Claude Opus 5.5?

"It still works" is as good a result as "it stopped working", and is published the same way.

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

- Limits per run: $2.50, 40 requests to the model and 20 minutes. If a limit cuts a pilot run, that limit is raised before the full study.
- With the pilot's average cost and 10% of the balance kept aside, the study uses the first design that fits: 3 repeats (192 runs) or 2 repeats (128). If neither fits, the protocol changes before any run that counts.

## Limits, stated in advance

- **Only large effects are visible.** In simulations with 20 tasks, 3 repeats and a 90% pass rate, the full loss of a rule that cut 30% of the lines was detected 97% of the time, 20% was detected 67% of the time and 10% only 15%. At a 60% pass rate, a 30% cut was detected 82% of the time and a 20% cut 43%. These numbers assume a spread between runs that has not been measured yet.
- **It compares each model as Claude Code ships it.** Claude Code 2.1.355 writes a slightly different system prompt for each one. For example, only Opus 5.5 is told to confirm actions that are hard to reverse. A difference between models can come from that text and not only from the weights.
- There is no placebo arm, so an effect could come from having any extra text and not from what the rules say. This limit was added after the result.
- 16 tasks can never show that rules are safe to remove at a 10-point margin.
- The tasks favor small fixes with precise issues in TypeScript. See also [Room for the rules to matter](#room-for-the-rules-to-matter).
- `json-to-csv-export` has two tasks, and the bootstrap treats all tasks as independent. The intervals may be slightly too narrow.
- Some tests of these projects fail inside the sandbox before any change. This is the same in every arm, and none of them is graded.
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
| Full test suite ends in the sandbox, checked after the study began. The reserve, which has little room, also comes out here | 10 | 6 |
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

In each round, both reviewers called one dropped candidate fair: `shipmark#23` in the first and `zod-to-openapi#412` in the second. They stay out: a dropped candidate does not come back because a review went well for it. GPT-6 Luna did not judge one of the 21 tasks, `syno#140`, which the other reviewer called unfair. The reviewers were run by hand in chats, and their names are as reported by the maintainer.

Each task is pinned by commit, and the issue text by its SHA-256. No third-party code is copied here, except the small parts that the patches of the second round quote.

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

Item 1 happened on 2026-12-21, items 2 to 16 on 2026-12-22, and items 17 to 19 on 2026-12-23, in Chile time (UTC-3). The times in the data are UTC. Items 1 to 11 came before any run on the current tasks.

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

11. **No human fairness review.** One was planned before the pilot. It needs a person who can judge those tests in depth, and the study had nobody for it. A quick vote would only look like a check, so it was removed. Each of the 19 tasks of that moment was called fair by two models in the blind reviews. If someone shows that a task is unfair before the full study starts, it is dropped. After that, it stays in the main result, and the report also shows the result without it.
12. **Pilot on the current tasks:** 12 runs, $3.81, $0.32 each. No limit cut a run, so none was raised. The 3 failed runs were all on `graphql-http#173`. Claude Opus 5.6 read them against the issue and the original code, and found no fault in the tests, so the task stays. At that price, 3 repeats cost about $72 and 2 repeats about $48. These runs do not count.
13. **An internet outage during the full study.** During the first 11 runs, the computer lost its connection for about 6 minutes. Three runs ended with a connection error and are repeated. A fourth, `pr-agent#867` with ponytail on Opus 5.6, was running during the outage and hit the 20-minute limit. It is repeated too, because the limit cannot be blamed on the model. We changed the status of that record by hand, from `time_cap` to `infra_error`, and the record says so. The other 7 were kept. Since then the runner waits while the API cannot be reached, and applies one rule to every arm: a run is repeated if it ended with a connection error, or if it hit the time limit and was offline for 30 seconds or more. Prompts, limits and grading did not change. By then the maintainer and Claude had seen the results of those 11 runs, all but one on Opus 5.6.
14. **Three tasks removed during the full study.** After 16 valid runs, the 4 runs of `pr-agent#860` and `pr-agent#867` that had time to end had all hit the 20-minute limit: both models, with and without rules. A free test with a fake model found the reason. When an agent runs the full test suite of that repository, it never ends inside the sandbox, and Claude Code waits for it. The same test on every other task found one more, `agav#1369`. Those three tasks measure our sandbox and not the rules, so they are out, and there is no replacement. This also means that the outage of item 13 was probably not what stopped `pr-agent#867`. The 12 valid runs on the other 16 tasks were kept. The only other change is that a temporary folder that cannot be deleted no longer stops the study.
15. **Three stops for money.** After 138 valid runs the API account ran out of credit, and the study went on with a key from another account. That one reached its monthly spend limit after 166, and two attempts to resume failed before the limit was raised. The 25 runs that ended with those errors were repeated, as the rule for API errors says. Models, prompts, limits and grading did not change. The runner prints a report each time it stops, so the maintainer and Claude saw partial numbers, with 1 and 2 complete tasks. Nothing was decided from them.
16. **A test that fails correct solutions**, found while reading the failed runs after the study ended. It is explained in [the result](#one-failed-run-is-the-fault-of-a-test). The blind reviews and our own had called that task fair. It stays in the main result, and the result without it is next to it.
17. **Checks added on 2026-12-23, after the result.** Two AI models reviewed the study, and a third one recomputed its numbers. After that we added the cost of a solved run, the share of test lines, the weakness of the pass rate check, the checks that leave one task out, the missing placebo as a limit, and the earlier work by Driftproof, which our own searches had missed. We also corrected a sentence that said two repositories have two tasks each: since item 14, only one does. We corrected the count of runs that touched other source files, and noted that the lower end of the pass rate comes from a lucky seed. No run, measure, threshold or reading changed.
18. **Earlier work added on 2026-12-23, after publishing.** The first published version did not mention the measurements by Upstash, Lunova and JetBrains. We found the first one in a search on X, and an AI model that reviewed our plans pointed to the other two. No run, measure, threshold, number or reading changed.
19. **A second round**, planned and run on 2026-12-23 with its own [protocol](round-2/README.md). It changes no number of this page. It found that the test of `nuxt/content#3975` rejects some solutions that work. In this round that task has 3 failed runs on Opus 5.6, 1 without rules and 2 with ponytail, and we cannot know if they are cases like that. They stay as failures.
