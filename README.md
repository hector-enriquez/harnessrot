# harnessrot

Your new model outgrew your CLAUDE.md. Find out which rules to cut.

Every rule, hook or skill in your agent harness is a bet on something the model could not do. New models make some of those bets expire. harnessrot shows which parts of your `CLAUDE.md`, `AGENTS.md` and skills still pay for their cost, and which ones only burn tokens on the model you use today.

**Status: design stage. The commands below are planned and do not work yet.** See [DESIGN.md](https://github.com/hector-enriquez/harnessrot/blob/main/DESIGN.md).

```bash
npx harnessrot audit            # free, local, reads your session traces
npx harnessrot decay --margin 10 --max-budget 5   # needs an API key
```

harnessrot is about decay caused by a model change. It is not an instruction-file linter, and it does not track rules that describe code that has since moved.

## License

MIT
