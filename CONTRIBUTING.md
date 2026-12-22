# Contributing

You do not need to write code or spend money to help. The project is at an early stage, so a good objection is worth as much as a pull request.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/contribute-dark.svg">
  <img src="assets/contribute-light.svg" alt="You open an issue and send a pull request from your fork. Free automatic checks run. Then the maintainer reviews and merges, or asks for changes." width="800">
</picture>

## Find your way in

| You are | What you can do today | What is in it for you |
|---|---|---|
| **AI developer** who uses coding agents | [Suggest a rule file](https://github.com/hector-enriquez/harnessrot/issues/new?template=study-idea.yml) worth testing. [Describe where your agent keeps its rules and logs](https://github.com/hector-enriquez/harnessrot/issues/new?template=adapter.yml) | Your agent gets supported sooner |
| **AI startup** or product team | Suggest the model change you are about to make, and the kind of rules you depend on. Never post private rules or code | A chance that the next study covers your decision |
| **AI lab** or model vendor | Point out settings that treat your model unfairly. Say who you work for | Your model is measured the way you mean it to run |
| **Coding agent maintainer** | Tell us how to run your agent headless, with no user settings, and how to read its logs | A correct adapter for your agent |
| **Rule file or skill author** | Tell us if we install or use your rules in the wrong way | Evidence of when your rules still help |
| **Researcher** or evals engineer | Attack the [protocol](study/README.md), the statistics or [a task](https://github.com/hector-enriquez/harnessrot/issues/new?template=unfair-task.yml) | A public study you can cite and reproduce |

## What is open and what is not

| Area | Open now? |
|---|---|
| Documentation, bugs, protocol criticism | Yes |
| `audit`: wrong numbers, formats it does not read | Yes. Send the `--redact` output, never a session log |
| Notes about an agent, for a future adapter | Yes, as an issue |
| Adapter code | Not yet. Claude Code works, and Codex will settle the interface |
| Community reports | Not yet. The report format comes with the first study |

Please open an issue before writing code for the last two, so your work is not lost.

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
- **Changing the study after seeing results:** changes to tasks, measures or thresholds must say so, and go in the protocol's [History](study/README.md#history).
- **AI tools are welcome.** Say that you used one, and check the result yourself. You are responsible for what you send.
- **Write in English**, in plain words.

By contributing you agree that your work is published under the [MIT license](LICENSE). There is no contributor agreement to sign.

## Independence

- Work for a company whose model, agent or rules are measured here? You are welcome. Say so in the issue or pull request.
- Tips, sponsorship and API credits do not buy a result, a better position or an early look at a report.
- Money or credits from a company that is measured are disclosed in the report.
