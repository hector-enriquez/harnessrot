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

> **Status: design stage.** The command-line tool does not work yet, and the [launch study](study/README.md#result) is finished.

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

## First study: is ponytail still worth it on Opus 5.6?

| | |
|---|---|
| **Question** | Does a popular rule file that asks for less code still help Claude Opus 5.6, and does it help less than on Claude Opus 5.5? |
| **Rule file** | [ponytail](https://github.com/DietrichGebert/ponytail) |
| **Measures** | Tasks solved, lines added and cost, always reported together |
| **Tasks** | 16 real issues from TypeScript repositories, graded with the tests of the pull request that fixed each one |
| **Result** | **It still works, and we found no decay.** On Opus 5.6, ponytail cut 43% of the source lines and 17% of the cost. It solved 42 of 48 runs, against 46 without it, a gap that may be chance. On Opus 5.5 it cut 49% and 26%, and solved 41 against 43 |
| **Read more** | [Full result and its limits](study/README.md#result). The protocol and the way to read the results were written first |

## Agents

| Agent | Status |
|---|---|
| Claude Code | First, in design |
| Codex | Next |
| Antigravity, Grok, Cursor, OpenCode, Gemini CLI and others | Not started. [Tell us how yours works](adapters/README.md) |

The first study compares two Claude models because that is the first adapter. Later reports can cover any model jump.

## Planned commands

These do not work yet.

```bash
npx harnessrot audit            # free, local, reads your session traces
npx harnessrot decay --margin 10 --max-budget 5   # needs an API key
```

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
