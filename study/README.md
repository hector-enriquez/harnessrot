# Launch study: do popular rule files age?

**Status: no results yet. The first task set was too easy. Its replacement, 20 real pull requests, is chosen in [real-tasks.json](real-tasks.json), but no model has run on it.** The design table below and the runner still describe the first set. The protocol was written before seeing any data. Every later change is listed under [Changes](#changes-after-the-pilot).

## Question

Do two widely used rule files help Claude Opus 5.6 less than they helped Claude Opus 5.5?

## Design

| | |
|---|---|
| Models | `claude-opus-5-5` and `claude-opus-5-6`, both at `high` effort |
| Rules | none, [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills), [ponytail](https://github.com/DietrichGebert/ponytail) |
| Tasks | 20 small JavaScript bug fixes and features in [tasks/](tasks/), graded by hidden tests |
| Repeats | 3 per cell, 360 runs in total |

Rule files are pinned by commit and sha256 in [config.json](config.json). They are downloaded at run time, not copied here.

- **Primary result:** decay in pass rate, for each rule file. See [DESIGN.md](../DESIGN.md) for the formula and the verdicts.
- **Secondary results:** cost, turns, and how often a run changes files outside the task's scope. New test files are not counted as out of scope.
- **Margin:** 10 points, fixed before running.
- **A run fails** if a hidden test fails, or if it hits the turn, time or cost limit. API errors are not failures; those runs are repeated.

## Changes after the pilot

**2026-12-22.** The pilot ran 3 tasks once in every cell: 18 runs, $2.20. All 18 passed, with and without rules, on both models. Tasks this easy cannot show decay, so the full study did not start.

Decided before any further run:

1. **Screening.** The other 17 tasks run once per model, without rules. A task that both models pass is replaced by a harder one. A task that at least one model fails is kept, after checking that the failure is the model's and not a flaw in the task. The 3 pilot tasks are replaced.
2. **New tasks** go through the same screening.
3. **Screening and pilot runs never count** in the results. Every cell of the final study is run again from zero.
4. **New secondary result:** lines of code added outside test files. Both rule files ask for small, simple changes, and pass rate does not measure that.

What this costs: the final tasks are chosen because Claude sometimes fails them without rules, so the results describe hard tasks, not everyday ones. The primary result, the margin, the models and the rule files stay the same.

### Second change: real pull requests

**2026-12-22.** Screening ran the other 17 tasks: 34 runs, $3.72, all passed. All 20 tasks are dropped. Most were solved in about 10 added lines, which leaves little room for the overbuilding that both rule files try to prevent.

The new tasks come from real pull requests. These criteria were written before searching:

- **Repository:** public, mostly TypeScript, not a fork or archived, 50 to 20,000 stars, with an MIT, Apache-2.0, BSD or ISC license.
- **Date:** the pull request was opened and merged between 2026-11-01 and 2026-12-21. The published training data cutoff of Claude Opus 5.6 is October 2026. An older fix could be in the training data of the new model and not the old one, which would look like decay.
- **Author:** not a bot, and no sign in the pull request or its commits that an AI tool wrote it. This cannot be proven, only checked for.
- **Size:** 1 to 10 source files and 15 to 400 changed source lines, plus at least one changed test file.
- **Problem statement:** it closes an issue that explains the problem. The agent gets the issue text, never the pull request.
- **Tests:** they run offline in under two minutes, fail before the fix and pass after it, three times in a row.
- **Fairness:** a task is dropped if its tests check something the issue does not say and the code does not suggest, such as a new function name or an exact message.
- **Spread:** at most two tasks per repository.

#### How the 20 were chosen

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

Planned measures, to be fixed before any paid run: source lines changed as the primary result, with the pull request's tests as the quality check. Files touched outside the pull request, cost and turns are secondary.

## Limits, stated in advance

- 20 tasks can only show large effects. In simulations, a real 20-point loss was detected about 70% of the time, and a 10-point loss about a quarter of the time, when the base pass rate was 70%.
- 20 tasks can never support `SAFE_TO_REMOVE` at a 10-point margin.
- The tasks are small and written for this study. If both models pass nearly all of them, the pass rate says nothing about decay, and the report will say so.
- The rule files also aim at things hidden tests do not measure, such as readable diffs and asking good questions. A result here is not a verdict on their quality.
- Two rule files are compared without correcting for multiple comparisons.

## Run it

You need Node 22+, Claude Code and git. The sandbox was tested on macOS only.

```bash
node study/check-tasks.mjs          # every task fails as given and passes with its solution
node --test study/stats.test.mjs    # statistics
node study/smoke.mjs                # isolation, against a fake local API
node study/run.mjs plan             # what would run
```

These commands are free. The next ones spend API credits and need `ANTHROPIC_API_KEY`:

```bash
node study/run.mjs pilot --paid --max-budget 5
node study/run.mjs screen --paid --max-budget 8
node study/run.mjs full --paid --max-budget 100
```

The runner reserves the per-run cap for every run in flight before starting another one, and stops when the budget is reached. Claude Code can pass its own per-run cap slightly, so also set a spend limit on the API key. Run the same command again to resume.
