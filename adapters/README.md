# Adapters

An adapter teaches harnessrot one coding agent. Each one lives in its own folder and does three things:

1. find the rule files that the agent reads;
2. read its local session logs;
3. run it headless and isolated.

| Agent | Rules and logs | Headless runs |
|---|---|---|
| [Claude Code](claude-code) | Works, used by `audit` | Only in the [launch study](../study/README.md) |
| Codex | Next | Not started |

The interface is not final: the second adapter will show what has to change. Use another agent, such as Antigravity, Grok, Cursor, OpenCode or Gemini CLI? [Tell us how it works](https://github.com/hector-enriquez/harnessrot/issues/new?template=adapter.yml) before writing code.
