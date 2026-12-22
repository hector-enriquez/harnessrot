# Launch study: do popular rule files age?

**Status: protocol and code are ready. No paid runs yet, so there are no results.** This page was written before seeing any data.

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
node study/run.mjs full --paid --max-budget 100
```

The runner reserves the per-run cap for every run in flight before starting another one, and stops when the budget is reached. Claude Code can pass its own per-run cap slightly, so also set a spend limit on the API key. Run the same command again to resume.
