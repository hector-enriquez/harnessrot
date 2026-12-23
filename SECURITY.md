# Security

## Report a vulnerability

Please do not open a public issue. Use the [private form](https://github.com/hector-enriquez/harnessrot/security/advisories/new). You should get an answer within 5 business days.

Useful reports include:
- a way for an agent under test to reach the network, the home folder, the answers or another run;
- a way for a task or a rule file to run code outside the sandbox;
- an API key or private data that ends up in logs or results.

If you find a key or private data in this repository, report it the same way.

## Supported version

Only the latest commit on `main`. There is no release yet.

## Before you run decay

- It checks out past commits of your repository and runs your setup command on them **with your own permissions and network**, install scripts included. Old commits install old dependencies.
- The code that the agent writes, and the tests that grade it, run without network, without access to your home folder and without writes outside a temporary copy. Tool folders in your `PATH`, such as nvm, can be read. This uses the sandbox of Claude Code and macOS `sandbox-exec`. **It is not a security boundary.**
- `ANTHROPIC_API_KEY` is given only to Claude Code. It is never written to disk by harnessrot. Use a key with a spend limit.
- Prepared tasks and results stay in `~/.harnessrot`. They hold copies of your code, so delete that folder when you finish.

## Before you run the study

It installs and runs third-party code. Install scripts are disabled and the code runs inside macOS `sandbox-exec`, which limits accidents. **It is not a security boundary.** Use an API key with a spend limit, and a machine without sensitive data if you can.
