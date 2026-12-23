# Contributing

You do not need to write code or spend money to help. The study is finished and no new features are planned, so a good objection is worth more than a pull request.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/contribute-dark.svg">
  <img src="assets/contribute-light.svg" alt="You open an issue and send a pull request from your fork. Free automatic checks run. Then the maintainer reviews and merges, or asks for changes." width="800">
</picture>

## Find your way in

| You are | What you can do | What is in it for you |
|---|---|---|
| **A developer who reviews code** | Compare [three versions of the same fix](study/round-2/data/README.md) and [tell us which one you would merge](https://github.com/hector-enriquez/harnessrot/issues/new?template=which-version.yml) | The first human judgment of this code |
| **Someone who knows one of the 15 projects** | Tell us [if a task is fair](https://github.com/hector-enriquez/harnessrot/issues/new?template=unfair-task.yml). Start with the [four open questions](study/README.md#help-us-find-what-is-wrong) | Your name in the study's History, if you want it |
| **AI developer** or startup with API credits | [Repeat the study](https://github.com/hector-enriquez/harnessrot/issues/new?template=replication.yml) with another model, effort or rule file | A tested setup, and a place to publish the result |
| **AI lab** or model vendor | Point out settings that treat your model unfairly. Say who you work for | Your model is measured the way you mean it to run |
| **Rule file or skill author** | Tell us if we install or use your rules in the wrong way | Evidence of when your rules still help |
| **Researcher** or evals engineer | Attack the [protocol](study/README.md) or the statistics | A public study you can cite and repeat |

## What is open and what is not

| Area | Open? |
|---|---|
| Criticism of the study, documentation, bugs | Yes |
| [Repeats of the study](reports/README.md) | Yes. Open an issue first |
| A tool to test your own rules | No. The [README](README.md#tools-to-test-your-own-rules) lists projects that work on this |

## Send a pull request

1. Open an issue first, unless it is a small fix.
2. Fork the repository and create a branch.
3. Make one change. Keep the pull request small.
4. Run the free checks. You need Node 24 and nothing to install:

   ```bash
   npm test
   ```

5. Open the pull request and fill in the template.

Only the maintainer, [Héctor Enríquez](https://github.com/hector-enriquez), can merge. Pull requests are squashed into one commit, and you stay as its author. If your first pull request shows its checks as waiting, they need the maintainer's approval to run.

## Rules

- **Never commit** API keys, session logs, private rules or client code. Session logs often contain all three.
- **Do not copy** third-party rule files or code here. Link to them with a commit.
- **Paid runs** are never needed for a pull request, and the automatic checks never do them.
- **Changing the study after seeing results:** every change must say so, and go in the protocol's [History](study/README.md#history). A task called unfair stays in the main result, and the report also shows the result without it.
- **AI tools are welcome.** Say that you used one, and check the result yourself. You are responsible for what you send.
- **Write in English**, in plain words.

By contributing you agree that your work is published under the [MIT license](LICENSE). There is no contributor agreement to sign.

## Independence

- Work for a company whose model, agent or rules are measured here? You are welcome. Say so in the issue or pull request.
- Tips, sponsorship and API credits do not buy a result, a better position or an early look at a report.
- Money or credits from a company that is measured are disclosed in the report.
