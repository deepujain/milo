---
name: switchyard
description: Evidence-backed PR maintenance for NVIDIA-NeMo/Switchyard.
---

# Switchyard Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/NVIDIA-NeMo/Switchyard
Snapshot: 2026-09-22, main at `107f79853395b89eea26620cad7ca63a80b13ea0`.

Read [shared contribution quality](../../references/contribution-quality.md),
[PR Repair output contract](../../references/sweep-output-contract.md),
and [learning log](references/learning-log.md). Plain sweep means PR Repair.
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Pulsar common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Pulsar deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Pulsar command does not allow.

- **Implement and test:** `.agents/skills/switchyard-docs`
- **CI and repair:** `.agents/skills/switchyard-testing-ci`
- **Review:** `.agents/skills/switchyard-rust-review`

## Repository contract

Refresh AGENTS.md, CONTRIBUTING.md, workflows, and .coderabbit.yaml before changes.
Use a contributor fork and target main. Follow-up commits preserve published
history; CONTRIBUTING.md prohibits force-push unless explicitly requested.
DCO sign-off is required, with Conventional Commit titles and subjects. Do not
add co-author trailers. Use the What, Why, Notes for reviewers PR template.
Small focused changes may go directly to PR; features/refactors or changes of
100+ lines require an issue and agreement first. Check linked development and
covering PRs, including the issue ledger, before implementing.

### Candidate overlap gate

Before implementation and again immediately before publication, read the live
issue body, comments and linked development, plus any available covering-PR
ledger. Search all authors' open PRs by issue number, symptom, affected symbol
and file path; inspect candidate diffs rather than matching titles alone.
Record the overlapping PR links and the uncovered behavior, if any, in the
candidate receipt. An open issue does not establish that it is unclaimed.

An existing implementation remains covering work while awaiting review, CI
authorization, conflict resolution or the release freeze. Do not open a second
implementation merely because the first is unmerged. If a concrete gap remains,
coordinate with the existing author or maintainer before publishing overlapping
work; require an explicit request before replacing it. See the source-linked
[duplicate-closure lessons](references/learning-log.md).

Rust crates own distinct layers: libsy routes; libsy-llm-client executes HTTP;
switchyard-runner parses TOML; switchyard-server serves; protocol defines IR;
switchyard-translation owns wire conversion. Prefer target configuration in
runner/client for destination-specific fields, as directed on PR #807. Python
wrappers live in switchyard and switchyard_rust; Rust bindings in switchyard-py.

## Validation and readiness

Rust toolchain is pinned to 1.96.1. Use cargo fmt --all --check,
cargo clippy --workspace --all-targets --locked -- -D warnings, and
cargo test --workspace --locked. CI also exercises the prefill-router feature.
Python uses uv/uv.lock, Ruff, mypy, pytest; live provider tests need separate
credentials and are not part of public CI. These commands are source-verified;
this bootstrap did not execute tests because no source changed.

Use these ordered categories:

1. Contribution policy: required DCO, PR Title, advisory Commitlint.
2. CI: CI Success aggregate; lint/actionlint, SPDX, Rust, mypy, Python 3.10/3.12/3.14, LiteLLM, slim install.
3. Documentation and packaging: applicable Documentation, Getting Started, Package portability workflows.
4. Automated review: CodeRabbit findings bound to the current head.

Append the shared universal tail. RFR means non-draft with contributor findings
addressed; disclose hosted automation still pending. RFM requires current CI
Success and DCO, required human approval, and any maintainer release hold lifted.
Do not equate a passing visible rollup with CI Success: inspect Actions runs by
head SHA because action_required runs may have no jobs or check rows.
CodeRabbit auto_incremental_review is false; after a substantive update, use one
supported manual review request when the last review covers an older head.
Do not bypass runner approval gates with empty commits.

## Limits and access

Configured default target/cap is 5 for replenishment; upstream numeric cap unknown.
Repair does not create new PRs. Authenticated gh and connected GitHub search were
usable at this snapshot. Failed-job rerun returned 403 requiring repository admin
rights. No cryptographic-signature requirement was found; DCO is distinct.
