<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="harnessrot" width="300">
  </picture>
</p>

<p align="center"><b>Do your agent rules still help after a model change? One study, with all its data.</b></p>

<p align="center">
  <a href="study/README.md">The study</a> ·
  <a href="study/data/runs.jsonl">Raw data</a> ·
  <a href="CONTRIBUTING.md">Check it or repeat it</a>
</p>

## Ponytail on Opus 5.6: 43% fewer lines, 17% cheaper, 42 of 48 solved instead of 46

[Ponytail](https://github.com/DietrichGebert/ponytail) is a popular rule file that asks coding agents for less code. We ran 16 real issues from TypeScript repositories with and without it, on Claude Opus 5.6 and Opus 5.5, 3 times each: 192 runs, graded with the tests of the pull request that fixed each issue.

| Change with ponytail | Opus 5.6 | Opus 5.5 |
|---|---|---|
| **Solved runs**, without and with | 46 and 42 of 48 | 43 and 41 of 48 |
| **Source lines added** | -43% | -49% |
| **Cost of a run** | -17% | -26% |
| **Cost of a solved run**, added after the result | -10%, may be zero | -22% |
| **Test lines added** | -48% | -58% |

- **It still does what it asks for.** The cut in lines is clear on both models. We detected no loss of effect on the new one, but a large one could still be there.
- **It also writes much less test code.** The 43% does not include tests. If you count them too, 69% of all the lines saved on Opus 5.6 are test lines.
- **We cannot say it is safe.** Fewer runs were solved on both models. The gap may be chance, and it may be real.
- **We cannot say the code is better.** We counted lines and ran tests. We did not judge quality, and we did not save the code.

**[Read the result with its intervals and limits](study/README.md#result).** The protocol and the way to read the numbers were written before the runs. Three tasks were removed during them, and [the history](study/README.md#history) says why.

## Check it

This prints the report again from the raw data. It is free, needs Node 24 and has nothing to install.

```bash
git clone https://github.com/hector-enriquez/harnessrot
cd harnessrot
node study/run.mjs report --out study/data
```

**What we need most is someone who knows one of these projects.** No person has reviewed the 16 tasks. There are [four open questions](study/README.md#help-us-find-what-is-wrong), and one of them covers half of all the failed runs.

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
