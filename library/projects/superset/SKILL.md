---
name: superset
description: Evidence-backed contribution workflow for apache/superset, the Apache Software Foundation data visualization platform (Flask/Python backend, React/TypeScript frontend).
---

# superset Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/apache/superset

Read [the shared contribution protocol](../../references/contribution-quality.md)
before selecting an issue, changing code, or opening a contribution.
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.
Use [the project learning log](references/learning-log.md) with the shared
[continuous learning loop](../../references/continuous-learning.md) after PR
outcomes or periodic project scans.
Use [the queue policy](references/queue-policy.md) before a scheduled or manual
sweep and replenish run.
Superset `repair` (and legacy `sweep`) maintains existing PRs only; `launch`
also fills eligible slots. Use the shared [sweep output contract](../../references/sweep-output-contract.md).

## Bootstrap status

Working checkout at `~/workspace/superset` (origin `{{you.github}}/superset` fork,
upstream `apache/superset`; shallow clone). The
[bootstrap report](references/bootstrap-report.md) records the host toolchain
and which lanes (npm engine, `docker compose`, pre-commit, uv) remain unproven.
Do not claim contribution-readiness for lanes not yet run.

## Repository-specific contribution contract

- Canonical remote is `https://github.com/apache/superset`; default branch is
  `master`. Fork, feature-branch, then open a PR that references an issue
  ("Before creating a PR, create an issue"). Feature requests belong in
  Discussions; large changes require a SIP approved before code review/merge
  (SIP-0 template: https://github.com/apache/superset/issues/5602).
- PR titles must match the enforced regex (CI `lint-check` fails otherwise):
  `^(build|chore|ci|docs|feat|fix|perf|refactor|style|test|other)(\(.+\))?(\!)?:\s.+`
  Breaking changes use `!` before the colon (e.g. `feat!:`).
- Fill in every section of the PR template: SUMMARY, before/after screenshots
  (required for UI changes; missing screenshots get a `need:screenshot` label
  and no review), TESTING INSTRUCTIONS, and the ADDITIONAL INFORMATION
  checklist (associated issue, feature flags, DB migration details, API
  changes). All outbound GitHub prose contains no em dash (`U+2014`).
- DB migrations follow the SIP-59 approval process (https://github.com/apache/superset/issues/13351):
  atomic, rollback-supported, backwards-compatible; upgrade and downgrade
  tested; runtime estimates and downtime expectations provided. CI enforces a
  single alembic head (`enforce-single-migration-head`,
  `check-db-migration-confict`).
- Before pushing, run `pre-commit` on staged files only (`git add .` then
  `pre-commit run`); do not fold unrelated repo-wide fixes into a PR. New
  Python deps go in `pyproject.toml` plus a pinned `requirements.txt`; new
  JS/TS deps go in `package.json`. License checks are enforced in CI.
- Respect `AGENTS.md` (https://github.com/apache/superset/blob/master/AGENTS.md):
  no `any`, no `.js` files, use `@superset-ui/core` wrappers instead of raw
  Ant Design, antd theming tokens, avoid custom CSS; Playwright for E2E
  (Cypress deprecated), Jest + React Testing Library, `test()` not `describe()`,
  unit tests preferred over integration over E2E; all new Python code typed and
  mypy-clean; prefer UUID primary keys on new models.
- Security: read `SECURITY.md` before evaluating any code path. Report
  vulnerabilities privately to security@superset.apache.org, never as public
  issues. The Admin role is fully trusted; the operator owns deployment-time
  decisions; the codebase enforces the role/capability matrix. Authorization
  uses Flask-AppBuilder decorators.
- Local `gh` CLI is authenticated as `{{you.github}}`: use it as the primary
  path for repository, issue, PR, check, and fork-branch operations. If the
  token later expires, re-check `gh auth status` before falling back to the
  connected GitHub integration for reads. Do not assume either client can
  comment or manage upstream PR metadata: confirm the exact mutation
  permission first. Merges are performed by ASF committers.
- Queue target: 5 authored open PRs (Starfighter default; no user-confirmed project
  override exists for superset). See references/queue-policy.md.

## Readiness check categories (derived from live required workflows)

Ordered categories for the readiness matrix; rows follow the shared sweep
output contract's universal tail:
- Lint and static gates: lint-check, pre-commit (current), check-hold-label,
  changes, labeler.
- Security and dependency review: dependency-review, License Check,
  validate-all-ghas, check-python-deps, sync-python-dep-requirements, Analyze /
  Analyze (python), python-dependency-liccheck.
- Migration and API policy: enforce-single-migration-head,
  check-openapi-spec-drift, frontend-check-translations.
- Build and packaging: frontend-build, test-load-examples,
  test-superset-extensions-cli-package (current).
- Frontend tests: cypress-matrix, playwright-tests-experimental,
  sharded-jest-tests (path-skipped on docs-only PRs).
- Backend tests: test-postgres-presto, test-mysql (path-skipped on these PRs).

## Trigger phrases

- setup superset
- contribute to superset
- repair superset
- fill superset
- train superset
- status superset
