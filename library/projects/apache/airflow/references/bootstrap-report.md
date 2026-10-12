# Apache Airflow bootstrap report

Canonical repository: https://github.com/apache/airflow
Snapshot date: 2026-09-01
Refresh trigger: before replenishment, after policy/CI changes, or when project
skill gaps block safe contribution.

## 2026-09-19 refresh (bootstrap-on-host, Linux VM)

- Contributor: `{{you.github}}`; `gh` CLI authenticated on this host (token scopes:
  gist, read:org, repo).
- Working checkout: `~/workspace/airflow` (origin `{{you.github}}/airflow`, upstream
  remote `apache` → `https://github.com/apache/airflow.git`, `main` tracking
  upstream at `61db43fb`, 2026-09-20T04:57:11Z).
- Toolchain verified on host: Python 3.12.3; `uv` 0.12.17 installed standalone
  at `~/.local/bin/uv` (this host ships no `uv`); `uvx ruff@0.14.6` verified
  working. A full `uv run --project <pkg> pytest` env prove-out is the pending
  lane — run it during the first real contribution, not during bootstrap.
- Policy drift since 2026-09-01: docs-only edits in `contributing-docs/`
  (Lang SDK matrix, PydanticAI vendor connections, Breeze Colima/Colima
  DOCKER_HOST setup, ERD Mermaid docs); no change to contribution requirements,
  Gen-AI disclosure policy, or CI gates observed.
- Open authored PRs (4, against queue target 5): #72658, #72652, #72402,
  #71430 — all non-draft, review required. One replenishment slot is open.

## Access and remotes

- Contributor: `{{you.github}}`; `gh` authenticated (keyring).
- Local clone path: `{{you.checkouts}}/worktrees/apache/airflow`
- Remotes: `apache` → upstream, `origin` → `git@github.com:{{you.github}}/airflow.git`
- Default branch: `main`

## Contribution surface (observed)

- Issues and PRs: GitHub only (`apache/airflow`).
- Contributing docs: `contributing-docs/` on `main` (PR checklist, static checks,
  Gen-AI disclosure requirements).
- Validation: `ruff`, `mypy`, `uv run --project <pkg> pytest`, optional `prek`,
  full CI on GitHub Actions.
- AI-assisted contributions require PR-template disclosure and `Generated-by:`
  footer per project policy.

## Architecture (high level)

- Monorepo: `airflow-core/`, `providers/*`, `airflow-ctl/`, Helm charts, docs.
- Airflow 3.x favors `airflow.sdk` over deprecated `airflow.models` patterns.
- Breeze/Docker available for integration testing; local `uv` preferred for
  focused unit tests.

## Author PR precedent ({{you.github}})

- Total PRs (GitHub): 31; open: 5; merged: 9 (verified via `gh` 2026-09-02).
- Open heads: #72402 (new, #72337), #72394, #71430 (review required),
  #69157 (approved, CI rerunning), #69150 (approved, merge-clean).
- Duplicate-PR risk is high — mandatory issue/PR overlap screen before new work.

## Bootstrap status

Project skill `projects/apache/airflow/SKILL.md` predates this report and remains
authoritative for the PR recipe. This report captures live queue and access
facts for scheduled sweeps.
