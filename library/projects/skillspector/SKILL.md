---
name: skillspector
description: Evidence-backed contribution workflow for NVIDIA/SkillSpector, a Python 3.12+ LangGraph security scanner for agent skills.
---

# skillspector Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/NVIDIA/SkillSpector

Read [the shared contribution protocol](../../references/contribution-quality.md)
before selecting an issue, changing code, or opening a contribution.
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.
Use [the project learning log](references/learning-log.md) with the shared
[continuous learning loop](../../references/continuous-learning.md) after PR
outcomes or periodic project scans.
Use [the queue policy](references/queue-policy.md) before a scheduled or manual
sweep and replenish run.
Plain `sweep` means PR Repair; explicit `launch` additionally fills eligible
slots to the live target/cap. Both use the shared [sweep output contract](../../references/sweep-output-contract.md).

## Bootstrap status

Bootstrap snapshot: 2026-09-19 (refreshed 2026-09-19; prior snapshot 2026-08-31).
Contribution-ready on this host: working checkout at `~/workspace/skillspector`,
`gh` authenticated as `deepujain` (device flow, 2026-09-19, `repo` scope), Python
3.12.3, `uv` 0.12.17, `make install-dev` clean, ruff lint and format-check green.
Refresh before selecting work: public issue and PR volume is high and project
policy or overlap can change quickly. Read the
[learning log](references/learning-log.md) and [queue policy](references/queue-policy.md).

## Repository-specific contribution contract

- Canonical remote is `https://github.com/NVIDIA/SkillSpector`; default branch
  is `main`. Fork, branch, then open a PR that references an issue.
- Every commit needs a DCO `Signed-off-by` trailer; use `git commit -s`. The
  public CI DCO job checks every contributor commit.
- Before selecting an issue, search current open PRs by issue number, title,
  affected rule/path, and linked development. The project currently has a high
  volume of overlapping analyzer and provider work.
- Python package source is `src/skillspector`; CLI is `skillspector.cli:app`.
  The LangGraph path is resolve input → build context → parallel analyzers →
  meta analyzer → report. See the bootstrap report for boundaries.
- Python is `>=3.12,<3.15`; `uv` is preferred when available. Use `make
  install-dev`, then `uv run make lint`, `uv run make format-check`, and the
  focused `uv run pytest ...` lane. `make test-ci` is the public unit-test
  equivalent; integration/provider tests need credentials or internal CI.
- New Python source needs SPDX headers. New analyzers need unit tests and,
  where applicable, fixtures. Preserve public CLI/JSON/SARIF contracts.
- Graph-proxy / lazy-export tests: simulate submodule clobber and package restore
  directly; do not rely on `patch.dict(sys.modules)` mid-suite when the compiled
  graph may already be loaded (#436, 2026-09-02). Temporarily clear any cached `lazy_graph.__dict__["invoke"]` before assertions,
  then restore its exact prior value or absence on teardown; CLI monkeypatch undo
  can cache the real bound method on the shared singleton. A raw pop without
  restoration leaks fixture state (#436 review, fixed in f176df0).
- Public PR CI runs lint, format, unit coverage, DCO, and conditional Docker
  smoke tests. Address current maintainer feedback in that PR’s repair workstream;
  pending review or CI on it does not block independent qualified replenishment.
- Local `gh` CLI is authenticated as `deepujain` (device flow completed
  2026-09-19; OAuth token scopes `gist`, `read:org`, `repo`): use it as the
  primary path for repository, issue, PR, check, and fork-branch operations.
  If the CLI token later expires, check the connected GitHub integration for
  read operations and user-fork branch updates; it is sufficient to update an
  existing branch and inspect PR/check state. Do not assume it can comment or
  manage upstream PR metadata: confirm the exact mutation permission first.
- Do not report security vulnerabilities publicly; follow `SECURITY.md`.

## Trigger phrases

- setup skillspector
- contribute to skillspector
- repair skillspector
- fill skillspector
- train skillspector
- status skillspector

## PR readiness categories

Use these ordered project rows before the shared status tail, from the live
[CI workflow](https://github.com/NVIDIA/SkillSpector/blob/main/.github/workflows/ci.yml):

1. **Lint and format**: `lint` (Ruff lint and format-check).
2. **Python unit tests**: `test-unit` (CLI version and `make test-ci`).
3. **Extension tests**: `OpenCode TypeScript Tests` (OpenCode and Pi security tests).
4. **Docker smoke**: `changes` path selection and conditional `docker-smoke`.
5. **DCO**: `DCO Check` over the complete contributor commit range.

Human-review readiness requires non-draft status, passing applicable CI, and
addressed valid findings. Merge readiness additionally requires maintainer
approval and applicable live merge gates. A behind count alone does not require
rebasing when mergeable and the live strict-status-check policy is disabled.
