# harnessrot design (v0)

> Your new model outgrew your agent rules. Find out which ones to cut.

## Thesis

Every rule, hook or skill in a coding-agent harness is a bet on something the model could not do on its own. When a new model ships, some of those bets expire. Teams keep months of `CLAUDE.md`, `AGENTS.md` and `.agents/skills` without knowing which parts still pay for their cost and which only burn tokens or hold the new model back.

harnessrot measures that, for any agent, with the user's own tasks.

## What harnessrot is not

- Not a linter for instruction files. agnix, lintlang and claudelint already do that.
- Not a detector of rules that describe code that has moved. That is `rulerot` (npm).
- Not a detector of skills that call CLI flags that no longer exist. That is `skillrot`.
- harnessrot is about decay caused by a **model change**.

## Commands

### `harnessrot audit` (works for Claude Code: free, local, no API key)

It reads local configuration files and session traces. The first adapter is Claude Code JSONL under `~/.claude/projects`, whose `usage` records `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` and `output_tokens`.

It reports three things:
1. **Rule files that were really loaded** (`CLAUDE.md`, `AGENTS.md`, rules), with token size, split by whether their last edit is older than the first use of the current model. That makes a file a candidate for a test. It does not show that the file decayed.
2. **Dead weight**: installed skills never invoked in the last N days. Only their name and description are loaded until a skill is invoked, so their cost is the description, not the body.
3. **Cache-adjusted cost**: estimated with the session's real cache hit and miss mix and the versioned price tables in `pricing/`. Per-rule cost is an attribution estimate and is labelled as such.

Rules for reading Claude Code traces correctly:
- **Deduplicate by message id, across files too.** The same message is written on several lines, and a forked session copies old messages to a new file. Summing every line more than doubles the cost.
- **Price 5-minute and 1-hour cache writes separately**, using `cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`. They cost 1.25x and 2x the input price.

How the cost of one file is estimated: its tokens pay the price of a cache write on the first request, and the price of a cache read on later ones, as long as the cache still covers the whole first prompt. Tokens are estimated as 1.3 for every 4 characters, because Claude 4.7 and later produce about 30% more tokens.

Speed depends on the size of the logs. One heavy user's 30 days, 3,159 files and almost 7 GB, take about 7 seconds with 8 workers.

It does not claim anything about attention degradation. Traces cannot measure it.

### `harnessrot decay` (works for Claude Code on macOS; API key, hard budget cap)

It runs tasks headless on two models, with and without the rules. Only tasks with deterministic verification count. Subscriptions are never used for automated runs; an API key is required.

**Tasks come from the user's own history.** `decay init` looks for commits of the current branch that change both code and tests, are small enough for one run, and pass a check: the commit's tests fail on the code from before it, and pass twice with the real change, inside the same sandbox that grades the agent. The prompt is the commit message, and the user can edit it in `harnessrot.json`.

**Before it spends anything**, it checks the tasks again if they changed, and rehearses with the real Claude Code and a fake model on the same computer: the rules must reach the model in one arm and not in the other, and the agent must be able to run the tests.

**The budget is a cap for each command.** A new run starts only if the limit of every run in progress still fits. A run that reports no cost counts as its whole limit, and stays out of the cost comparison. Claude Code checks the limit of a run after each answer, so one run can pass it by a little.

**Paid runs are never thrown away.** Each one is written down as soon as it is graded, and Ctrl-C lets the finished ones be graded. The same run is not paid again for another plan: today's new model can be the old one of the next comparison. A run that breaks twice after it cost money counts as not solved, and the report says so.

**A result has no verdict until the plan is finished.** Stopping when the numbers look good would spoil the test. Runs are ordered so that a budget that ends early still leaves whole tasks.

**The headline number is the change between models**, not the result on one model:

```
help(model) = pass rate with the rules - pass rate without them
decay       = help(old model) - help(new model)
```

The pass rate is one of two measures. The launch study also compares how many lines a correct solution adds, because both rule files it tests ask for less code. The [study protocol](study/README.md#how-the-result-will-be-read) has the table that tells apart a rule the new model made obsolete, a rule that stopped working and a rule that now hurts.

A rule that never helped has not decayed. A rule that helped the old model and does nothing for the new one has.

Isolation:
- The repository's own agent files are removed in every arm, or the arm without rules would have rules.
- Every run gets a fresh repository with a single commit. A `git worktree` would share history, where the agent could find the fix.
- Rules are placed where the agent really loads them (`CLAUDE.md` in the project), not injected as a system prompt.
- The user's own configuration, memory, skills and MCP servers are not loaded.
- Bash runs sandboxed: no network, no writes outside the workspace, no reads from the home folder. This limits accidents; it is not a security boundary.

Grading happens in a copy, after the agent has finished, with hidden tests the agent never saw. Nothing the agent did to tests, test configuration, `package.json` or lockfiles counts.

### `harnessrot report`

It writes a Markdown table plus a JSON manifest that validates against `reports/schema.json` and is ready to submit as a PR to `reports/`.

## Verdicts

Each number is the change with the rules on the new model, with a bootstrap interval that resamples tasks, not runs: 97.5% for tasks solved and lines, 95% for cost and turns, as in the launch study. The margin is set before running, 10 points unless `harnessrot.json` says otherwise. The first row that fits decides:

| Verdict | Condition |
|---|---|
| `INCONCLUSIVE` | Fewer than 10 tasks |
| `HARMFUL` | Fewer tasks are solved with the rules: the whole interval is below 0, and at least 6 tasks changed |
| `USEFUL` | More tasks are solved with the rules: the whole interval is above 0, and at least 6 tasks changed |
| `SAVES` | The rules clearly cut lines of code or cost |
| `SAFE_TO_REMOVE` | The interval of tasks solved is below the margin, and there are enough tasks to have seen a benefit that size |
| `NO_SIGNAL_WITH_COST` | The rules clearly add cost |
| `INCONCLUSIVE` | Anything else |

Why 6: with fewer tasks that changed, an exact paired test cannot reach 5%, even if all of them agree.

Decay is a separate answer, and it needs both models. It is found only if the rules had a clear benefit on the old model, in tasks solved or in lines, and the loss of that benefit is clear too.

`SAVES` comes with a warning when the average of tasks solved drops by more than the margin, because fewer lines do not excuse fewer solved tasks.

**Why `SAFE_TO_REMOVE` needs a task minimum.** If every task ties, the bootstrap interval collapses to `[0, 0]`, which looks like proof with only 3 tasks. It is not: with zero losses in N tasks, a loss rate of `1 - 0.025^(1/N)` is still compatible with the data. That is 17% for 20 tasks. A 10-point margin needs at least 36 tasks.

## Repository layout

```
study/      the launch study: tasks, isolated runner, statistics. Frozen, so that it can be reproduced
bin/, core/ the command line, `audit` and `decay`
adapters/   one folder per agent (claude-code first; codex next; community: gemini-cli, opencode, cursor)
pricing/    versioned price tables: input, output, cache write (5m and 1h), cache read
reports/    community decay reports per model jump, to be validated by schema in CI
```

Contribution rules: no CLA, fast review, one adapter or one report per PR. See [CONTRIBUTING.md](CONTRIBUTING.md).

## reports/ schema (planned: strict, enforced in CI)

The schema does not exist yet. Each report will record:
- exact `model_id` and run dates, for both models;
- `harness_source` with repo and commit SHA;
- task suite hash and the verification type of each task;
- raw results per task and repeat;
- tokens and real cost;
- `margin` and the decision rule;
- the exact reproduction command.

## Launch study (first entry in reports/)

How do popular public rule files age when the model changes? The protocol is in [study/README.md](study/README.md).

## Not in v0.1

- Bisecting rule files section by section. It multiplies the cost and can wait.
- Checks for prose rules without a matching hook. Linters already cover this.
- Tasks graded by a language model.

## Stack

- JavaScript modules with no dependencies and no build step, to be distributed with `npx harnessrot`.
- No telemetry.
- MIT license.
