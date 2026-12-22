# harnessrot design (v0)

> Your new model outgrew your CLAUDE.md. Find out which rules to cut.

## Thesis

Every rule, hook or skill in a coding-agent harness is a bet on something the model could not do on its own. When a new model ships, some of those bets expire. Teams keep months of `CLAUDE.md`, `AGENTS.md` and `.agents/skills` without knowing which parts still pay for their cost and which only burn tokens or hold the new model back.

harnessrot measures that, for any agent, with the user's own tasks.

## What harnessrot is not

- Not a linter for instruction files. agnix, lintlang and claudelint already do that.
- Not a detector of rules that describe code that has moved. That is `rulerot` (npm).
- Not a detector of skills that call CLI flags that no longer exist. That is `skillrot`.
- harnessrot is about decay caused by a **model change**.

## Commands

### `harnessrot audit` (free, local, no API key, under 5 seconds)

It reads local configuration files and session traces. The first adapter is Claude Code JSONL under `~/.claude/projects`, whose `usage` records `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` and `output_tokens`.

It reports three things:
1. **Always-loaded files** (`CLAUDE.md`, `AGENTS.md`, rules), with token size.
2. **Dead weight**: installed skills never invoked in the last N days. Only their name and description are loaded until a skill is invoked, so their cost is the description, not the body.
3. **Cache-adjusted cost**: estimated with the session's real cache hit and miss mix and the versioned price tables in `pricing/`. Per-rule cost is an attribution estimate and is labelled as such.

It does not claim anything about attention degradation. Traces cannot measure it.

### `harnessrot decay` (API key, hard budget cap)

It runs the user's tasks headless, in isolation, for example `claude -p --setting-sources "" --strict-mcp-config --disable-slash-commands --append-system-prompt-file <harness> --max-budget-usd <cap>`. Only tasks with deterministic verification count: tests, build, linter or diff assertions. Subscriptions are never used for automated runs; an API key is required.

Steps:
1. **Naked baseline**: the full harness against the naked model (minimal build and test commands only).
2. **Optional stochastic bisection** over sections, with repeats at every step. It stops when the effect falls under the minimum detectable effect.

Every comparison is paired per task. Results come from a paired bootstrap over tasks, or McNemar when there is one run per task.

### `harnessrot report`

It writes a Markdown table plus a JSON manifest that validates against `reports/schema.json` and is ready to submit as a PR to `reports/`.

## Verdicts

The margin `delta` is set with `--margin` (default 10 points for small suites, 3 for large CI suites) and is pre-registered in the manifest.

| Verdict | Condition |
|---|---|
| **Harmful (remove)** | Full harness scores worse than naked, beyond the paired-bootstrap noise, or costs much more with a quality drop |
| **Useful (keep)** | Full harness beats naked beyond the noise |
| **No detected signal, real cost (prune candidate)** | No measurable gain and +X% tokens, turns or latency. The 95% CI is always shown, for example `[-7, +4]`, with a note that small effects are not ruled out |
| **Verified non-inferior (safe to remove)** | The lower bound of the paired CI is above `-delta` |

Sample-size note: with zero discordant failures in N tasks, the 95% upper bound is about 3/N. With 20 tasks, non-inferiority at 3 points is impossible to show. The CLI states this instead of reporting "inconclusive" without explanation.

## Repository layout

```
adapters/   one folder per agent: read config, parse traces, run headless in isolation
            (claude-code first; codex next; community: gemini-cli, opencode, cursor)
pricing/    versioned price tables: input, output, cache write, cache read
reports/    community decay reports per model jump, validated by schema in CI
core/       audit, decay, report
study/      the launch study (2x2 matrix)
```

Contribution rules: no CLA, fast review, one adapter or one report per PR.

## reports/ schema (strict, enforced in CI)

Each report records:
- exact `model_id` with snapshot and date, for both models;
- `harness_source` with repo and commit SHA;
- task suite hash and the verification type of each task;
- raw results per task and repeat;
- tokens and real cost;
- `margin` and the decision rule;
- the exact reproduction command.

## Launch study (first entry in reports/)

The question: how do the best public harnesses age when the model changes?

The design is a 2x2 matrix:
- previous model vs new model;
- full harness vs naked.

The first pair is `claude-opus-5-5` vs `claude-opus-5-6`, which have the same list price. The study uses small tasks with 100% deterministic verification, 3 repeats per cell, a few popular public harnesses and a hard cost cap per run.

If an LLM-graded eval suite is reused, only cases with deterministic assertions are used, or a hand-audited sample of the grader's verdicts is published.

With 20 tasks only large effects are detectable. The report says so.

## Stack

- TypeScript, distributed with `npx harnessrot`.
- No telemetry.
- Open source license to be added before the first working release.
