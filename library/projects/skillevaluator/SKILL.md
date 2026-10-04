---
name: skillevaluator
description: Evidence-backed contribution workflow for NVIDIA/SkillEvaluator.
---

# SkillEvaluator contribution skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/NVIDIA/SkillEvaluator

Read [the shared contribution protocol](../../references/contribution-quality.md),
[the canonical sweep output contract](../../references/sweep-output-contract.md),
and [the queue policy](references/queue-policy.md) before selecting or publishing
work. Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence. Record durable outcome-driven changes in
[the learning log](references/learning-log.md).

## Contribution contract

- Base work on `main` and publish through a contributor fork. Never push to the
  canonical repository.
- Keep changes narrow and issue-linked. Search open issues, linked development,
  open pull requests, title/error phrases, and affected paths before coding.
- Add focused regression tests, update `CHANGELOG.md` for user-visible changes,
  and run `make lint`, `make test`, and `make build` in proportion to the change.
- Validate public integer configuration by exact runtime type before numeric
  bounds so booleans, floats, and NaN cannot reach provider or loop logic.
- Pin security-completeness exceptions to the exact producer version, analyzer
  identities, reason codes, and work accounting; unknown shapes fail closed.
- Every commit needs a Developer Certificate of Origin `Signed-off-by` trailer.
- Use the repository pull-request sections `Summary`, `Verification`, and
  `Release Impact`; report limitations rather than hiding them.
- Never submit private benchmark data, credentials, or security findings through
  a public issue. Follow the repository security policy for vulnerabilities.

## Architecture routing

- CLI entry and shared CLI types: `src/skillevaluator/cli.py` and `cli_core.py`.
- Tier 1 validation/reporting: `src/skillevaluator/tier1/`.
- Tier 2 embeddings and deduplication: `src/skillevaluator/embedding/` and
  `src/skillevaluator/deduplication/`.
- Tier 3 execution and Harbor integration: `src/skillevaluator/tier3/`.
- Packaged policy/configuration: `src/skillevaluator/config/`; documentation:
  `docs/`; mirrored tests: `tests/`.

## Readiness matrix categories

Report these project-owned categories in this order before the shared status
tail:

1. **CI**: CI `Classify changes`, Python 3.12 and 3.13 tests, both HTML parser
   compatibility jobs, RHEL 8 security install, package build, Tier 2 on macOS
   and Windows, Tier 3 macOS contract and progress, and native Windows local
   mode fail-closed proof.
2. **Security**: Security `Classify changes`, Gitleaks, dependency review, and
   every current-head CodeQL result, including the platform CodeQL status when
   GitHub reports it separately from the workflow job.
3. **DCO**: the `DCO` check from the DCO Check workflow.

Use the live workflow/check names as authority when this inventory changes and
update this mapping rather than flattening the project into generic checks.

## GitHub access path

Public web and HTTPS clone are usable for read evidence. A GitHub device login
completed on 2026-09-14, creating a reusable account-level `gh` session for
`deepujain`; the contributor fork is `git@github.com:deepujain/SkillEvaluator.git`.
Fork creation, SSH push, pull-request creation, and read APIs were verified with
PRs #142 and #143. Upstream approval allowed all three workflows to pass on
their original heads. A later maintainer merge from `main` created new
`action_required` runs on both branches, so treat approvals and green checks as
head-specific: preserve remote maintainer commits, refresh the PR head, and do
not carry an older head's success forward.

## Trigger phrases

- setup skillevaluator
- contribute to skillevaluator
- repair skillevaluator
- fill skillevaluator
- train skillevaluator
- status skillevaluator
