# Repeats of the study

This folder is for repeats done by other people. There are none yet.

A repeat can change one thing: the model, the effort, the rule file, the agent or the tasks. A result that disagrees with ours is as welcome as one that agrees.

1. [Open an issue](https://github.com/hector-enriquez/harnessrot/issues/new?template=replication.yml) first, and say what you will change.
2. Follow [the steps to run it](../study/README.md#run-it). Start from [the config of the second round](../study/round-2/config.json): copy it, change it and add `--config your-config.json` to the commands of `run.mjs`. Paid runs use your own API key. Our first round, with 192 runs, cost $95. The second one, with 240, cost $139.
3. **Save the code that each run writes.** We did not in the first round, and nobody can judge it now. The runner does it if your config has `"saveCode": true`, as that one does.
4. Send a pull request with a folder that has your `config.json`, your `runs.jsonl` and a short `README.md`: dates, models, what you changed and what you found. Remove private data first.
