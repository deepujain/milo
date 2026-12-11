# Contributing to Starfighter

Thanks for helping. Starfighter is a local web app and Mac app that runs coding agents
through a PR's whole life, plus the skill library those agents read. Bug fixes, new
project adapters, skills and interface work are all welcome.

## Before you start

- Open an issue first for anything larger than a small fix, so the approach is agreed before you build it.
- Read [page responsibilities](docs/page-contracts.md) before changing navigation or adding controls, and
  [the factory file](docs/factory.md) before changing how runs are routed or priced.

## Set up

Requires Node.js 22+, Git and the GitHub CLI (`gh`). A coding agent CLI (Codex, Claude Code or
Grok Build) is needed only to start runs.

```sh
npm install
npm run dev
```

Open [localhost:4317](http://localhost:4317). There is no build step.

## Make the change

- Match the code around you: its naming, layout and comment density.
- Keep personal data out of tracked files: no names, logins, emails, home paths or machine names.
  Tests use placeholders such as `monalisa` and `/home/mona`.
- Keep runtime state out of Git. It lives under `.starfighter/`, which is ignored.
- Put a project's guidance in its adapter under `library/projects/<project>/`, not in shared references.

## Validate the change

```sh
npm run check
python3 -m unittest discover -s library/tests -p 'test_*.py'
```

Add or update a test for every behavior you change. A change to the web interface should also be
checked in a browser, in both light and dark themes.

## Submit the pull request

1. Sign every commit (`git commit -S`) so GitHub shows it as verified.
2. Add a Developer Certificate of Origin sign-off to every commit (`git commit -s`), which certifies
   that you wrote the change or have the right to submit it under the project's license. The full text
   is at [developercertificate.org](https://developercertificate.org/).
3. Describe what changed, why, and how you tested it.
4. Confirm the diff contains no secrets, credentials or unrelated changes.

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
