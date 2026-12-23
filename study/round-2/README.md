# Second round: a whole rule file, or one sentence?

**Status: planned. No model has run yet.** This page was written before any run of this round, and after the result of [the first one](../README.md).

## Why a second round

The first round left three gaps:

1. **We did not save the code**, so nobody could judge it.
2. **There was no other text to compare with.** Ponytail has about 2,700 characters. We could not tell if all of it matters.
3. **Fewer runs were solved with ponytail**, 42 against 46, and that could be chance.

## Questions

1. **Does ponytail's whole file cut more source lines than one sentence taken from it?**
2. **Is the number of solved runs lower with ponytail than without rules?**

Any answer is published the same way.

## Design

| | |
|---|---|
| Model | `claude-opus-5-6`, at `high` effort |
| Tasks | The same 16, with the same tests |
| Arms | No rules. Ponytail's `AGENTS.md`, the same file as before. One sentence |
| Repeats | Up to 5 per cell: 48 runs per repeat, 240 in total |
| Everything else | The same Claude Code, limits, isolation and grading as the first round |

**The sentence is a literal quote from ponytail's first paragraph:** "You solve the whole problem with the least new code." We did not write our own, because its wording would be our choice.

**How many repeats count.** The budget has a fixed cap, and one repeat ends before the next one starts. Only repeats with all 48 runs count. The money decides where it stops, and not the result. Nobody can look and then choose, because the rule is written here.

**The code of every run is saved**, with the last message of the agent.

## How the result will be read

The rule is in [stats.mjs](stats.mjs) and was written before any run. Each question has a 2.5% error rate, so that the pair keeps 5%. The first row that applies wins.

**Question 1.** The change in source lines between ponytail and the sentence, on tasks that passed at least once in the three arms, with a 97.5% bootstrap interval over tasks.

| Reading | Condition |
|---|---|
| `TOO_FEW_TASKS` | Fewer than 10 tasks are left |
| `FILE_CUTS_MORE` | The whole interval is below zero |
| `SENTENCE_CUTS_MORE` | The whole interval is above zero |
| `ABOUT_THE_SAME` | The whole interval is between -20% and +20% |
| `UNCLEAR` | Anything else |

**Question 2.** Solved runs with ponytail and without rules, on all 16 tasks, with an exact test that compares the arms inside each task.

| Reading | Condition |
|---|---|
| `FEWER_SOLVED` or `MORE_SOLVED` | p is below 0.025 |
| `NOT_SHOWN` | Anything else. **This does not mean that the rules are safe** |

This test replaces the bootstrap of the first round for this question, because that one could hardly find a drop. Its answer is only about these 16 tasks.

Solved runs, source lines and cost are always published together.

**Secondary results**, which cannot change a reading:

- The sentence against no rules.
- The cost of a run and of a solved run.
- Question 2 with both rounds together. The first round was already known, so this is not a clean test.
- Source lines without comments and blank lines.
- How many runs added tests that fail on the original code and pass on the code of that run. A test like that catches the bug.

## Limits, stated in advance

- **It will probably miss a real drop in solved runs.** In [simulations](simulate.mjs), if the drop of the first round is real, 4 repeats find it 23% of the time and 5 repeats 33%.
- It is good at question 1. If the sentence does half of the cut, the simulations tell them apart every time with 4 repeats. If it does three quarters, 80% of the time. If it does 90%, only 21%.
- The tasks are the same, so this cannot tell what happens on others. No person has reviewed them.
- We already knew the result of the first round when we wrote this.
- There is still no neutral text of the same length. [Driftproof](https://driftproofhq.com/reports/016/) did that comparison for this file on two other models.
- Only one model is tested, so this round says nothing about changes between models.

## Earlier work on the same question

Added on 2026-12-23, after the runs of this round had started. Nothing in the design changed.

[Lunova](https://lunova.lk/blog/ponytail-claude-code-benchmark) already compared ponytail's file with one sentence, on Opus 5.5 and 3 tasks, with 5 runs of each. Its sentence saved nothing consistently, and ponytail wrote fewer lines of code in the three tasks. The sentence was its own wording. Ours is a quote from ponytail, on another model and 16 tasks.

## Run it

```bash
node study/prepare.mjs
node study/round-2/simulate.mjs
node study/run.mjs plan --config study/round-2/config.json
node study/run.mjs full --config study/round-2/config.json --paid --max-budget 145
node study/round-2/report.mjs study/results/round-2
```

Only the command with `--paid` spends API credits. Run it again to resume. With `STUDY_FAKE_API` set, the runner uses a local server that stands in for the model, and spends nothing. A full repeat was rehearsed that way before this page was published.
