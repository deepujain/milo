---
name: inspect-evals
description: Evidence-backed contribution workflow for UKGovernmentBEIS/inspect_evals, including eval reproducibility, task versioning, generated artifacts, draft PR delivery, and gated fork CI.
---

# Inspect Evals Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/UKGovernmentBEIS/inspect_evals

Read [the shared contribution protocol](../../references/contribution-quality.md), [the canonical sweep output contract](../../references/sweep-output-contract.md), [the queue policy](references/queue-policy.md), and [the learning log](references/learning-log.md) before selecting an issue, changing code, or opening a contribution. Read the [bootstrap report](references/bootstrap-report.md) only when refreshing this adapter or when a decision needs its source evidence.

## Contribution contract

- Use `main` as the upstream default branch. Work on a contributor-fork branch and open every agent-authored PR as a draft. Never push to canonical `main`.
- Before code changes, read upstream `DEVELOPMENT_CONTEXT.md`, `AGENTS.md`, `CLAUDE.md`, and `agent_artefacts/repo_context/REPO_CONTEXT.md`. Treat the generated repository context as a lead and verify it against current source and public issue or PR evidence.
- Check the live `CONTRIBUTING.md` and `APPROVED_CONTRIBUTORS.md` before selecting implementation work. As of 2026-09-24, upstream accepts PRs only from pre-approved contributors; issue assignment alone does not grant eligibility. If the current account is absent, record this publication blocker for all missing slots instead of implementing or opening PRs. Anyone may still report a demonstrated evaluation issue using the documented issue and log-upload process.
- Eligible contributors may submit bug fixes and updates to existing evals. New eval implementations belong in an external repository and enter through the register issue workflow.
- For ordinary code contributions, begin with an issue and obtain assignment before implementation. Screen issue bodies, comments, relationships, and development links, then search open PRs by issue number, title phrase, failure text, and affected paths.
- Do not answer human review comments. The user must write those replies. Agent replies to clearly labelled automated reviews are permitted and must identify the writing agent.
- Use the repository PR template. Launch the checklist from evidence and keep "Allow edits from maintainers" enabled.

## Architecture and ownership

- `src/inspect_evals/<eval>/` owns bundled eval task, dataset, solver, scorer, README, and `eval.yaml` behavior. `src/inspect_evals/_registry.py` registers bundled tasks through the `inspect_ai` entry point declared in `pyproject.toml`.
- `register/<eval>/eval.yaml` owns metadata for externally maintained evals. Registration automation is implemented under `.github/scripts/register_submission/`; edit that code rather than embedding policy logic in workflow YAML.
- `src/inspect_evals/metadata.py` defines internal and external metadata schemas. `tools/generate_readmes.py` and asset generators own derived README and asset-manifest sections. Edit source metadata and regenerate derived files.
- `packages/<eval>/` contains isolated packages with their own lockfiles. Root dependency changes and isolated package dependency changes require `make lock-isolated`.
- Workflow security changes must follow `.github/security/workflow-security-model.md`. Privileged workflows cannot execute PR-controlled composite actions.

## Correctness and reproducibility

- Treat each evaluation as a measurement instrument. Distinguish a model failure from an evaluation, judge, parser, data, sandbox, or download failure.
- A change that can affect scores or the task interface requires the decision process in `TASK_VERSIONING.md`. Update the task version, eval README changelog, and a `changelog.d` fragment when required.
- Pin correctness-critical datasets, repositories, downloads, and container images. Declare `external_assets` in `eval.yaml`; regenerate `ASSETS.yaml` and `internal/audits/asset-actions.yaml` when those assets change.
- Scorer, metric, or grader-consumption changes require the repository scoring-change workflow and evidence at the changed scoring boundary.

## Toolchain and validation

- Use the repository-pinned `uv`; do not use `pip`, a hand-created virtual environment, bare `python`, or bare `pytest`.
- Setup: `uv sync --group dev`. Focused tests: `uv run pytest tests/<eval>`. Include required markers and relevant dataset, Docker, slow, mock end-to-end, or model-run evidence.
- Focused quality checks normally include `uv run ruff format <paths>`, `uv run ruff check <paths>`, `uv run mypy <paths>`, and `uv run python tools/run_autolint.py <eval>` when an eval changes.
- Broad validation is `make check`. Tests for isolated packages run through the matching tox environment and are not part of the root pytest suite.
- An eval change is not fully validated by unit tests alone. When the environment allows it, run a small relevant end-to-end eval and inspect its transcript. Name unavailable model credentials, containers, datasets, hardware, or paid inference as an untested boundary.
- Fork PR heavy tests require a maintainer-applied `ok to test` label. A new commit revokes it. Skipped external checks are not passing evidence.

## Prose and delivery

- Follow upstream Markdown spacing and no-hard-wrap rules. Follow the repository style guide for documentation, PR bodies, code comments, and commit messages, including its prohibited sentence shapes and vocabulary.
- Do not use U+2014 in outbound GitHub prose.
- Re-read the PR head, base comparison, checks, review threads, task version, changelog, and generated-file state immediately before delivery.

## Trigger phrases

- setup inspect-evals
- contribute to inspect-evals
- repair inspect-evals
- fill inspect-evals
- train inspect-evals
- status inspect-evals
