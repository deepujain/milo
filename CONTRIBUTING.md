# Contributing to Milo

Thanks for helping. Milo is a local web app and Mac app that runs coding agents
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
npm run dev
```

Open [localhost:4317](http://localhost:4317). There is no build step.

## Make the change

- Match the code around you: its naming, layout and comment density.
- Keep personal data out of tracked files: no names, logins, emails, home paths or machine names.
  Tests use placeholders such as `monalisa` and `/home/mona`.
- Use `SPDX-License-Identifier: Apache-2.0` in new Milo source files.
  Run `node scripts/spdx-headers.mjs --write` to add missing headers.
- Keep upstream licenses and copyright notices with bundled files. Document
  their source and any local changes in [third-party notices](THIRD-PARTY-NOTICES.md).
- Keep runtime state out of Git. It lives under `.milo/`, which is ignored.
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
2. Sign off every commit (`git commit -s`). See [Signing Off Your Work](#signing-off-your-work).
3. Describe what changed, why, and how you tested it.
4. Confirm the diff contains no secrets, credentials or unrelated changes.

## Signing Off Your Work

* We require that all contributors "sign-off" on their commits. This certifies that the contribution is your original work, or you have rights to submit it under the same license, or a compatible license.

  * Any contribution which contains commits that are not Signed-Off will not be accepted.

* To sign off on a commit you simply use the `--signoff` (or `-s`) option when committing your changes:
  ```bash
  $ git commit -s -m "Add cool feature."
  ```
  This will append the following to your commit message:
  ```
  Signed-off-by: Your Name <user@example.com>
  ```

* Full text of the DCO (https://developercertificate.org/):

  ```
    Developer Certificate of Origin
    Version 1.1

    Copyright (C) 2004, 2006 The Linux Foundation and its contributors.

    Everyone is permitted to copy and distribute verbatim copies of this
    license document, but changing it is not allowed.


    Developer's Certificate of Origin 1.1

    By making a contribution to this project, I certify that:

    (a) The contribution was created in whole or in part by me and I
        have the right to submit it under the open source license
        indicated in the file; or

    (b) The contribution is based upon previous work that, to the best
        of my knowledge, is covered under an appropriate open source
        license and I have the right under that license to submit that
        work with modifications, whether created in whole or in part
        by me, under the same open source license (unless I am
        permitted to submit under a different license), as indicated
        in the file; or

    (c) The contribution was provided directly to me by some other
        person who certified (a), (b) or (c) and I have not modified
        it.

    (d) I understand and agree that this project and the contribution
        are public and that a record of the contribution (including all
        personal information I submit with it, including my sign-off) is
        maintained indefinitely and may be redistributed consistent with
        this project or the open source license(s) involved.
  ```

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
