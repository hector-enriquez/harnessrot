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

## Before you run the study

It installs and runs third-party code. Install scripts are disabled and the code runs inside macOS `sandbox-exec`, which limits accidents. **It is not a security boundary.** Use an API key with a spend limit, and a machine without sensitive data if you can.
