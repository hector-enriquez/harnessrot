<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="harnessrot" width="300">
  </picture>
</p>

<p align="center"><b>Do your agent rules still help? One study in two rounds, with its data.</b></p>

<p align="center">
  <a href="study/round-2/README.md">Second round</a> ·
  <a href="study/README.md">First round</a> ·
  <a href="study/round-2/data">Data and code</a> ·
  <a href="CONTRIBUTING.md">Check it or repeat it</a>
</p>

## One sentence cut more code than the whole rule file

[Ponytail](https://github.com/DietrichGebert/ponytail) is a popular rule file that asks coding agents for less code. We ran 16 real issues from TypeScript repositories on Claude Opus 5.6, 5 times each: without rules, with the whole file, and with one sentence taken from it.

> You solve the whole problem with the least new code.

| 240 runs on Opus 5.6 | No rules | Whole file, 2,721 characters | One sentence, 52 characters |
|---|---|---|---|
| **Solved runs**, of 80 | 74 | 76 | 73 |
| **Source lines added** | | -41% | **-50%** |
| **Cost of a run** | | -15% | **-27%** |
| **Cost of a solved run** | | -17% | **-26%** |
| **Test lines added** | | -46% | -60% |

- **On these tasks, one sentence was enough to get the cut.** The gap with the file is clear, but not big: 3.5 source lines per run.
- **Both also write much less test code.** In all but one of the 240 runs, at least one test still catches the bug, but that is a low bar.
- **We cannot say that any of them is safe.** 10 of the 16 tasks were solved every time, so they could hardly show a difference. [Shorter code can also cover fewer cases](study/round-2/README.md#shorter-code-can-cover-fewer-cases) that no test checks.
- **We cannot say which code is better.** No person has judged it. [The code of the 240 runs is here](study/round-2/data/code), so you can.

**[Read the second round, with its intervals and limits](study/round-2/README.md).** Its plan was published before the first run.

## Does it still work after a model change?

That was the first round: ponytail against no rules, on two models, with 192 runs.

| Change with ponytail | Opus 5.6 | Opus 5.5 |
|---|---|---|
| **Solved runs**, without and with | 46 and 42 of 48 | 43 and 41 of 48 |
| **Source lines added** | -43% | -49% |
| **Cost of a run** | -17% | -26% |
| **Cost of a solved run**, added after the result | -10%, may be zero | -22% |
| **Test lines added** | -48% | -58% |

**It still does what it asks for.** We detected no loss of effect on the new model, but a large one could still be there. The drop in solved runs did not appear again in the second round.

**[Read the first round, with its intervals and limits](study/README.md#result).** Its protocol was also written before the runs. Three tasks were removed during them, and [the history](study/README.md#history) says why.

## Check it

This prints both reports again from the raw data. It is free, needs Node 24 and has nothing to install.

```bash
git clone https://github.com/hector-enriquez/harnessrot
cd harnessrot
node study/round-2/report.mjs
node study/run.mjs report --out study/data
```

**What we need most is someone who knows one of these projects.** No person has reviewed the 16 tasks. There are [four open questions](study/README.md#help-us-find-what-is-wrong), and one of them covers about half of the failed runs in both rounds.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
  <img src="assets/how-it-works-light.svg" alt="The same tasks run on the old and the new model, with and without rules. The comparison shows whether the rules still help, stopped helping or get in the way." width="800">
</picture>

## Status: a finished study, not a product

No new features are planned. If you want a tool to test your own rules, these projects already work on it. We have not tested them.

| Project | What it says it does |
|---|---|
| [Driftproof](https://github.com/driftproofhq/driftproof) | Tests skills with and without them, and repeats the same tests on each new model. It also [tested ponytail](https://driftproofhq.com/reports/016/), on Haiku 5.5 and Sonnet 5.5 |
| [homefield](https://github.com/sandeepsirodia/homefield) | Turns your own git history into a private benchmark |
| [rulecov](https://github.com/Yiwit/rulecov) and [deadrules](https://github.com/lazizpapi/deadrules) | Remove one rule or section at a time and look for changes |
| `/doctor prompt-audit`, in Claude Code | Reads your rules and skills, and looks for instructions written for older models. It does not run tests |

This repository also has `audit`, a small command for Claude Code. It reads your local logs and lists the rules you last edited before your current model, with an estimate of what they cost. It sends nothing, changes nothing and cannot tell if a rule helps.

```bash
node bin/harnessrot.js audit
```

## How this is built

Written by [Héctor Enríquez](https://github.com/hector-enriquez) with Claude Code, and commits say so. The study compares two Claude models, so its protocol states where Claude took part in choosing the tasks.

## License

[MIT](LICENSE)
