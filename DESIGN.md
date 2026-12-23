# harnessrot design (v0)

> **Status, 2026-12-23: the study is finished and the tool is not being developed.** `audit` works. `decay` and `report` below are a design, kept for whoever wants to use it.
>
> There is an experimental `decay` in [pull request 5](https://github.com/hector-enriquez/harnessrot/pull/5). It is not merged because its verdict has a known fault: if the rules lose up to 5 of 10 tasks but make the runs cheaper, it says that the rules save work.

## Thesis

Every rule, hook or skill in a coding-agent harness is a bet on something the model could not do on its own. When a new model ships, some of those bets expire. Teams keep months of `CLAUDE.md`, `AGENTS.md` and `.agents/skills` without knowing which parts still pay for their cost and which only burn tokens or hold the new model back.

The idea was a tool that measures that, for any agent, with the user's own tasks. The study tested the method on one rule file.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/decay-dark.svg">
  <img src="assets/decay-light.svg" alt="Illustration, not results. On the old model, tasks solved rise a lot with the rules. On the new model they barely rise. Decay is the help on the old model minus the help on the new model." width="800">
</picture>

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

### `harnessrot decay` (not finished: API key, hard budget cap)

It runs tasks headless on two models, with and without the rules. Only tasks with deterministic verification count. Subscriptions are never used for automated runs; an API key is required.

**The headline number is the change between models**, not the result on one model:

```
help(model) = pass rate with the rules - pass rate without them
decay       = help(old model) - help(new model)
```

The pass rate is one of two measures. The launch study also compares how many lines a correct solution adds, because the rule file it tests asks for less code. The [study protocol](study/README.md#how-the-result-will-be-read) has the table that tells apart a rule the new model made obsolete, a rule that stopped working and a rule that now hurts.

A rule that never helped has not decayed. A rule that helped the old model and does nothing for the new one has.

Isolation:
- The repository's own agent files are removed in every arm, or the arm without rules would have rules.
- Every run gets a fresh repository with a single commit. A `git worktree` would share history, where the agent could find the fix.
- Rules are placed where the agent really loads them (`CLAUDE.md` in the project), not injected as a system prompt.
- The user's own configuration, memory, skills and MCP servers are not loaded.
- Bash runs sandboxed: no network, no writes outside the workspace, no reads from the home folder. This limits accidents; it is not a security boundary.

Grading happens in a copy, after the agent has finished, with the original `package.json` and hidden tests the agent never saw.

### `harnessrot report` (not built)

It writes a Markdown table plus a JSON manifest that validates against `reports/schema.json` and is ready to submit as a PR to `reports/`.

## Verdicts

Intervals are 95% bootstrap intervals that resample tasks, not runs. `effect` is the pass rate without the rules minus the pass rate with them. The margin is set before running.

| Verdict | Condition |
|---|---|
| `HARMFUL` | The whole interval is above 0: removing the rules improves the pass rate |
| `USEFUL` | The whole interval is below 0: removing the rules hurts |
| `SAFE_TO_REMOVE` | The interval is above `-margin`, and there are enough tasks to have seen a loss that size |
| `NO_SIGNAL_WITH_COST` | None of the above, and the rules measurably add cost |
| `INCONCLUSIVE` | Anything else |

The first two need at least 10 tasks.

**Why `SAFE_TO_REMOVE` needs a task minimum.** If every task ties, the bootstrap interval collapses to `[0, 0]`, which looks like proof with only 3 tasks. It is not: with zero losses in N tasks, a loss rate of `1 - 0.025^(1/N)` is still compatible with the data. That is 17% for 20 tasks. A 10-point margin needs at least 36 tasks.

## Repository layout

```
study/      the launch study: tasks, isolated runner, statistics, raw data
bin/, core/ the command line and the audit
adapters/   where each agent keeps its rules and logs (only claude-code)
pricing/    versioned price tables: input, output, cache write (5m and 1h), cache read
reports/    repeats of the study done by other people
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## What a report should record

This was planned as a strict schema and was not built. It is still a good list for a repeat of the study:
- exact `model_id` and run dates, for both models;
- `harness_source` with repo and commit SHA;
- task suite hash and the verification type of each task;
- raw results per task and repeat;
- tokens and real cost;
- `margin` and the decision rule;
- the exact reproduction command;
- the code that each run wrote. The study did not save it, and should have.

## The study

Is ponytail, a popular rule file, still worth it on Claude Opus 5.6? It still cuts source lines there: 43% fewer, at 17% lower cost per run. It solved 42 of 48 runs, against 46 without it. We detected no decay, and could have missed one. The result, its limits and the protocol are in [study/README.md](study/README.md).

## Left out on purpose

- Bisecting rule files section by section. It multiplies the cost and can wait.
- Checks for prose rules without a matching hook. Linters already cover this.
- Tasks graded by a language model.

## Stack

- JavaScript modules with no dependencies and no build step, not on npm: the package with that name is only a placeholder.
- No telemetry.
- MIT license.
