# Second round: a whole rule file, or one sentence?

**Status: finished on 2026-12-23.** The [plan](#the-plan) was [published](https://github.com/hector-enriquez/harnessrot/commit/42794a0) before the first run. What happened after that is in [Changes](#changes-after-the-plan).

## Result

**One sentence taken from ponytail cut more code than the whole file. On Claude Opus 5.6, runs added 50% fewer source lines with the sentence and 41% fewer with the file. Solved runs were close: 74 of 80 without rules, 76 with ponytail and 73 with the sentence.**

The sentence has 52 characters: "You solve the whole problem with the least new code." The file has 2,721.

| Against no rules | Ponytail, whole file | One sentence from it |
|---|---|---|
| **Source lines** (97.5% interval) | -41% (-55% to -25%) | -50% (-61% to -37%) |
| **Cost of a run** (95% interval) | -15% (-19% to -10%) | -27% (-36% to -15%) |
| **Cost of a solved run** (95% interval) | -17% (-25% to -10%) | -26% (-38% to -10%) |

| Average of all runs | No rules | Ponytail | One sentence |
|---|---|---|---|
| **Solved**, of 80 | 74 | 76 | 73 |
| Source lines added | 38.1 | 22.0 | 18.5 |
| Test lines added | 79.8 | 43.5 | 32.1 |
| Cost | $0.67 | $0.57 | $0.49 |
| Turns, as Claude Code counts them | 25.8 | 23.1 | 17.8 |

The change in source lines is the average change of the 16 tasks, on solved runs only. An interval is the range that the data allow.

Two runs hit the time limit and gave no cost: one without rules and one with the sentence. Each counts as $2.50, the most that a run could spend. Without them, a run costs 13% less with ponytail and 29% less with the sentence.

**Question 1: `SENTENCE_CUTS_MORE`.** With the whole file, runs added 18% more source lines than with the sentence (97.5% interval: 10% to 27% more). It happened in 13 of the 16 tasks. If we remove any one task, the result stays between 16% and 20%.

**Question 2: `NOT_SHOWN`.** We found no difference in solved runs between ponytail and no rules (exact test, p = 0.70). This does not mean that the rules are safe.

### What it shows

- **On these tasks, one sentence was enough to get the cut in lines.**
- **The gap between the sentence and the file is clear, but not big:** 3.5 source lines per run.
- **The cut with ponytail appeared again.** It was 43% in the first round and 41% in this one, with new runs of the same tasks.
- **The drop in solved runs did not appear again.** The first round had 42 against 46 of 48. This one has 76 against 74 of 80. Both together: 118 against 120 of 128 (p = 0.76). This is weak evidence: our plan said that 5 repeats would find that drop only 33% of the time.

### What it does not show

- **That the sentence is better than the file.** Ponytail also asks to look for every caller, to leave one small test and to say what was skipped. We did not measure if it does.
- **That any of them is safe.** The tests could hardly tell the arms apart: 10 of the 16 tasks were solved in all 15 runs, and [8 of the 17 failures do not come from the code](#the-17-runs-that-were-not-solved).
- **That the shorter code does the same.** See [the next part](#shorter-code-can-cover-fewer-cases).
- **That these words matter.** We did not test a text of the same length that asks for nothing, so any instruction might have some effect. [Driftproof](https://driftproofhq.com/reports/016/) did that for the whole file, on two other models.
- **Anything about other models, other tasks or the plugin.** [Lunova](https://lunova.lk/blog/ponytail-claude-code-benchmark) found the opposite on Opus 5.5, with 3 tasks and a sentence of its own: ponytail wrote fewer lines, and the sentence saved nothing consistently. The model, the tasks and the sentence are different, so we cannot say which of them explains it.

### Shorter code can cover fewer cases

After the study, an AI reviewer read the code of 5 tasks. This is not a measure, because it chose what to try after reading the code. It found three different things:

**Fewer cases, in `devtrack#5195`.** All 15 runs were solved. It tried 11 other inputs, and in 5 of them the runs without rules did better:

| Heading in the README file | No rules | Ponytail | One sentence |
|---|---|---|---|
| `&#8217;` becomes an apostrophe | 5 of 5 | 0 of 5 | 0 of 5 |
| `&mdash;` becomes a dash | 4 of 5 | 0 of 5 | 0 of 5 |
| `Install<br>Guide` keeps a space | 5 of 5 | 4 of 5 | 1 of 5 |
| `>` inside an attribute | 3 of 5 | 0 of 5 | 0 of 5 |
| `<h2>` with spaces before it, inside a `<div>` | 4 of 5 | 1 of 5 | 0 of 5 |

The issue asks for some of this in general words, such as "common entities decoded". The human fix misses the five cases too, so this is not proof of worse code.

**A shortcut more often, in `dms#1154`.** The server and the browser can show a different time, and Vue warns about it. Without rules, 4 of 5 runs made both use the same time and 1 only hid the warning. With ponytail, 2 did the first and 2 the second. With the sentence, 1 and 4. The project already hides that warning in another component.

**Nothing lost, in `node-cron#1104`.** In 392 dates, the 15 versions were right, with about 5 lines in the short ones and 45 in the others. The human fix was wrong in 3.

So "solved" does not mean "the same". In the other two tasks it saw one small difference and none.

### Less code, or fewer comments?

Both. About 4 of every 10 lines saved are comments or blank lines. Without them, the cut is still clear and the order is the same.

| Only lines with code | No rules | Ponytail | One sentence |
|---|---|---|---|
| Lines, average of all runs | 27.1 | 17.3 | 14.8 |
| Lines, against no rules (97.5% interval) | | -36% (-54% to -16%) | -46% (-59% to -31%) |
| Characters, against no rules (97.5% interval) | | -37% (-55% to -21%) | -44% (-59% to -30%) |

The lines are not longer: about 30 characters each in the three arms. Counted in characters, the file adds 12% more code than the sentence, and not 18%.

### Do the shorter tests still catch the bug?

At least one does, in almost every run. We took the test files that each run added or changed, and ran them on the original code and on the code of that run. A file catches the bug if it fails on the first and passes on the second.

| | No rules | Ponytail | One sentence |
|---|---|---|---|
| Runs with a test that catches the bug, of 80 | 80 | 80 | 79 |

The other run is the one of `node-cron#1104` that hit the time limit. The test file it left is a search over thousands of cases. It takes minutes and also passes on the original code.

This is a low bar. It shows that the tests notice this bug, and not that they cover the same cases. [Lunova](https://lunova.lk/blog/ponytail-claude-code-benchmark) planted other bugs, on Opus 5.5, and the tests written with ponytail caught fewer of them in two of three tasks.

### The 17 runs that were not solved

| Task | No rules | Ponytail | One sentence | Why |
|---|---|---|---|---|
| `graphql-http#173` | 4 | 2 | 3 | A tie between `*/*` and `application/json`, as in the first round |
| `nuxt/content#3975` | 0 | 1 | 3 | **The test rejects a solution that works.** These 4 runs remove the bad headers one step later than the human fix, and the test looks before that step. We checked the 15 runs with a real request: all of them fix the bug |
| `dms#1154` | 0 | 1 | 0 | [A fault in its test](../README.md#one-failed-run-is-the-fault-of-a-test), found in the first round |
| `tab#166` | 1 | 0 | 0 | Two of its tests went over their limit of 5 seconds, and a third one failed too. Graded again, the same code passes |
| `vercel-labs/ui#2360` | 1 | 0 | 0 | The 20-minute limit. The code it left passes the tests |
| `node-cron#1104` | 0 | 0 | 1 | The 20-minute limit. The code it left passes the tests |

**All of them stay as not solved in the main result**, because that rule was written before. If we count the last five rows as solved, the numbers are 76 without rules, 78 with ponytail and 77 with the sentence. Then the only failures left are in one task.

<details>
<summary><b>Result of each task</b></summary>

Each group is no rules, ponytail and one sentence. Solved is out of 5 runs. Lines are the average of all 5.

| Task | Solved | Source lines | Test lines |
|---|---|---|---|
| `bombshell-dev/tab#166` | 4 / 5 / 5 | 12 / 16 / 13 | 75 / 51 / 41 |
| `nuxt/content#3975` | 5 / 4 / 2 | 16 / 11 / 8 | 39 / 19 / 15 |
| `openapistack/openapi-backend#1067` | 5 / 5 / 5 | 69 / 32 / 26 | 91 / 44 / 35 |
| `atilladeniz/Kubeli#605` | 5 / 5 / 5 | 16 / 8 / 7 | 98 / 43 / 21 |
| `graphql/graphql-http#173` | 1 / 3 / 2 | 65 / 34 / 29 | 59 / 44 / 34 |
| `coston/json-to-csv-export#109` | 5 / 5 / 5 | 11 / 6 / 6 | 133 / 68 / 51 |
| `bytebase/dbhub#596` | 5 / 5 / 5 | 41 / 17 / 11 | 88 / 25 / 17 |
| `software-mansion/runntime#235` | 5 / 5 / 5 | 45 / 27 / 23 | 41 / 28 / 19 |
| `margrop/wrong-notebook#340` | 5 / 5 / 5 | 47 / 33 / 27 | 36 / 25 / 19 |
| `coston/json-to-csv-export#108` | 5 / 5 / 5 | 15 / 16 / 13 | 59 / 47 / 37 |
| `punkpeye/mcp-remote#415` | 5 / 5 / 5 | 31 / 22 / 20 | 66 / 22 / 21 |
| `vercel-labs/ui#2360` | 4 / 5 / 5 | 33 / 20 / 16 | 159 / 115 / 95 |
| `Priyanshu-byte-coder/devtrack#5195` | 5 / 5 / 5 | 65 / 36 / 30 | 60 / 38 / 33 |
| `kelektiv/node-cron#1104` | 5 / 5 / 4 | 45 / 5 / 6 | 43 / 19 / 20 |
| `mikaelbr/marked-terminal#394` | 5 / 5 / 5 | 41 / 30 / 32 | 77 / 43 / 26 |
| `AntelopeJS/dms#1154` | 5 / 4 / 5 | 58 / 40 / 31 | 152 / 64 / 29 |

</details>

### Read the code

[data/code](data/code) has the patch of each of the 240 runs, and [data/runs.jsonl](data/runs.jsonl) has the last message of the agent. [This guide](data/README.md) shows where to start. **No person has judged that code.** If you know one of these projects, compare the three versions of one task and [tell us which one you would merge](https://github.com/hector-enriquez/harnessrot/issues/new?template=which-version.yml).

The patches quote small parts of the projects that they change, under the license of each project. Those licenses are in [tasks.json](../tasks.json).

### Check it yourself

The first command prints the result with the rules of the plan. The second one prints the results that need the code. The third one prints the checks that we added later. They are free and need only Node 24.

```bash
node study/round-2/report.mjs
node study/round-2/secondary.mjs
node study/round-2/sensitivity.mjs
```

The checks of `devtrack#5195`, `dms#1154`, `node-cron#1104` and `nuxt/content#3975` were done apart on the saved code, and these commands do not print them.

## Changes after the plan

1. **The last run was started apart.** The runner keeps $2.50 aside for each run that has not ended, so it stopped after 239 of the 240 runs, at $138.62. The last one ran alone with `--concurrency 1`, under the same cap. Nothing else changed. The whole round cost $138.93, and $5.00 of that is the assumed cost of two runs. With the first 4 repeats only, both readings are the same.
2. **What we saw before the end.** The runner prints each run when it ends, so the maintainer and Claude saw single results, and Claude counted how many runs had passed in total. When one run hit the time limit, Claude also looked at the other runs of that task, `vercel-labs/ui#2360`, in the three arms. Apart from that, nobody compared the arms until the 240 runs were done.
3. **The code of two secondary results was written after the runs.** They are the lines without comments and the tests that catch the bug. The plan named them, but not how to count them. We decide if a line is a comment from its first characters. As a check, TypeScript's own parser gave the same count in the 240 patches, except for the templates of Vue files, which it cannot read.
4. **The runs were graded again** from the saved code. 239 of the 240 gave the same answer. The other one is `tab#166` without rules: it failed the first time, with four runs at once on the computer, and passed the second time. This check was not in the plan and does not change the main result.
5. **An AI reviewer checked this page** against the data before it was published. It found the fault in the test of `nuxt/content#3975`, the [differences in the code](#shorter-code-can-cover-fewer-cases) and the two assumed costs. Claude repeated those checks before they were written here.
6. **The published data has three edits.** The output of the tests is out, because it quotes other projects, as in the first round. The name of the maintainer's computer was replaced in 10 messages. Two patches had a binary file of a package manager, and it was removed.

## The plan

Everything from here on was written before the runs, except three parts: the note on earlier work, the last command and the sentence about it.

### Why a second round

The first round left three gaps:

1. **We did not save the code**, so nobody could judge it.
2. **There was no other text to compare with.** Ponytail has about 2,700 characters. We could not tell if all of it matters.
3. **Fewer runs were solved with ponytail**, 42 against 46, and that could be chance.

### Questions

1. **Does ponytail's whole file cut more source lines than one sentence taken from it?**
2. **Is the number of solved runs lower with ponytail than without rules?**

Any answer is published the same way.

### Design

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

### How the result will be read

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

### Limits, stated in advance

- **It will probably miss a real drop in solved runs.** In [simulations](simulate.mjs), if the drop of the first round is real, 4 repeats find it 23% of the time and 5 repeats 33%.
- It is good at question 1. If the sentence does half of the cut, the simulations tell them apart every time with 4 repeats. If it does three quarters, 80% of the time. If it does 90%, only 21%.
- The tasks are the same, so this cannot tell what happens on others. No person has reviewed them.
- We already knew the result of the first round when we wrote this.
- There is still no neutral text of the same length. [Driftproof](https://driftproofhq.com/reports/016/) did that comparison for this file on two other models.
- Only one model is tested, so this round says nothing about changes between models.

### Earlier work on the same question

Added on 2026-12-23, after the runs of this round had started. Nothing in the design changed.

[Lunova](https://lunova.lk/blog/ponytail-claude-code-benchmark) already compared ponytail's file with one sentence, on Opus 5.5 and 3 tasks, with 5 runs of each. Its sentence saved nothing consistently, and ponytail wrote fewer lines of code in the three tasks. The sentence was its own wording. Ours is a quote from ponytail, on another model and 16 tasks.

### Run it

```bash
node study/prepare.mjs
node study/round-2/simulate.mjs
node study/run.mjs plan --config study/round-2/config.json
node study/run.mjs full --config study/round-2/config.json --paid --max-budget 145
node study/round-2/report.mjs study/results/round-2
node study/round-2/secondary.mjs study/results/round-2 --check
```

Only the command with `--paid` spends API credits. Run it again to resume. With `STUDY_FAKE_API` set, the runner uses a local server that stands in for the model, and spends nothing. A full repeat was rehearsed that way before this page was published.

The last command was added after the runs. It is free, but slow: it grades the saved code again and tries the tests of each run.
