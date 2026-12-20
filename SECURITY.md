# Milo security

## Report a vulnerability privately

If **Security → Report a vulnerability** is available in this repository,
use it to send the maintainers a private report. Otherwise, contact the
maintainer who granted you access through the same private channel.
If you need a contact, ask for a private reporting channel without describing
the vulnerability.

Keep sensitive details out of public issues, pull requests and comments.
Do not attach credentials, complete agent transcripts or a copy of `.milo/`.

## What to include

- The Milo commit, operating system and affected component.
- The permissions, agent provider and automation settings involved.
- Minimal steps to reproduce the problem in a disposable project.
- The impact you observed, with secrets and private project details removed.

If a credential was exposed, revoke it at its provider. If an agent can
still take unintended actions, switch on **Monitor Only** in **Settings →
Projects** on each affected machine.

Please coordinate disclosure with the maintainers while they investigate
the report and prepare a fix.
