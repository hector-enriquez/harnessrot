<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="harnessrot" width="300">
  </picture>
</p>

<p align="center"><b>Your new model outgrew your agent rules. Find out which ones to cut.</b></p>

<p align="center">
  <a href="study/README.md">Launch study</a> ·
  <a href="DESIGN.md">Design</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

> **Status: early.** `audit` works for Claude Code, from a copy of this repository. `decay`, the command that measures if a rule still helps, does not exist yet, and the launch study has no results yet.

Every rule, hook or skill you give a coding agent is a bet on something the model could not do alone. New models make some of those bets expire. harnessrot will measure which parts of your `AGENTS.md`, `CLAUDE.md` and skills still help, and which ones only cost tokens on the model you use today.

The idea is not tied to one vendor. Any coding agent that reads rules has this problem each time its model changes.

## The idea

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/decay-dark.svg">
  <img src="assets/decay-light.svg" alt="Illustration, not results. On the old model, tasks solved rise a lot with the rules. On the new model they barely rise. Decay is the help on the old model minus the help on the new model." width="800">
</picture>

A rule that never helped has not decayed. A rule that helped the old model and does nothing for the new one has.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
  <img src="assets/how-it-works-light.svg" alt="The same tasks run on the old and the new model, with and without rules. The comparison shows whether the rules still help, stopped helping or get in the way." width="800">
</picture>

The first version will measure each rule file as a whole. Testing it section by section comes later.

## First study: do popular rule files age?

| | |
|---|---|
| **Question** | Do two widely used rule files help Claude Opus 5.6 less than they helped Claude Opus 5.5? |
| **Rule files** | [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) and [ponytail](https://github.com/DietrichGebert/ponytail) |
| **Tasks** | 20 real issues from TypeScript repositories, graded with the tests of the pull request that fixed each one |
| **Results** | None yet. The [protocol](study/README.md) and the way to read the results were written first |

## Agents

| Agent | Status |
|---|---|
| Claude Code | `audit` works |
| Codex | Next |
| Antigravity, Grok, Cursor, OpenCode, Gemini CLI and others | Not started. [Tell us how yours works](adapters/README.md) |

The first study compares two Claude models because that is the first adapter. Later reports can cover any model jump.

## Try it

`audit` lists the rules you wrote before your current model, and the skills you never use. It is free, needs Node 20 or later, and has nothing to install. It is not on npm yet.

```bash
git clone https://github.com/hector-enriquez/harnessrot
node harnessrot/bin/harnessrot.js audit
```

An example with made-up data:

```text
Your model: claude-opus-5-6 since 2026-12-21, before that claude-opus-5-5

Rules written before claude-opus-5-6: 2
  Written for another model, most expensive first. They may still help: test before you delete.

  file                                                        tokens     cost  last edit
  ~/code/shop/CLAUDE.md                                        2,407    $1.83  2026-11-09
  ~/code/api/AGENTS.md                                         1,199    $1.04  2026-11-29

Skills never used in 30 days: 31 of 40
  Their names and descriptions take 1,310 tokens in each session: $9.20
```

- **Private.** It reads your logs on your computer, sends nothing and changes nothing. Use `--redact` before you share a result.
- **An estimate.** Costs use API list prices and your real cache use. A subscription does not bill them.
- **Not a verdict.** It finds what to test. It cannot tell if a rule helps.

Planned, and not working yet: `harnessrot decay --margin 10 --max-budget 5`, which needs an API key.

## What it is not

- **Not an instruction-file linter.** It measures whether rules help, not how they are written.
- **Not a check for outdated references.** Rules that describe code that has since moved are a different problem.

## Contributing

AI developers, startups, labs, agent maintainers, rule authors and researchers can all help, with or without code. **[Find your way in](CONTRIBUTING.md#find-your-way-in).**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/contribute-dark.svg">
  <img src="assets/contribute-light.svg" alt="You open an issue and send a pull request from your fork. Free automatic checks run. Then the maintainer reviews and merges, or asks for changes." width="800">
</picture>

## How this is built

Written by [Héctor Enríquez](https://github.com/hector-enriquez) with Claude Code, and commits say so. The study compares two Claude models, so its protocol states where Claude took part in choosing the tasks.

## License

[MIT](LICENSE)
