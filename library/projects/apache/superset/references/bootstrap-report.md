# Apache Superset bootstrap report

Snapshot: 2026-09-14

Canonical repository: https://github.com/apache/superset

## Observed contribution contract

- Default branch: `master`. Upstream remote: `apache`. Fork remote: `origin`
  (`{{you.github}}/superset`). Local checkout:
  `{{you.checkouts}}/worktrees/apache/superset`.
- Issues and PRs live on GitHub (not JIRA). PR titles follow
  [Conventional Commits](https://www.conventionalcommits.org/) prefixes
  (`fix:`, `docs:`, `feat:`, etc.). Source:
  [Developer Portal — Contribution Guidelines](https://superset.apache.org/developer_portal/contributing/guidelines).
- Before non-trivial PRs, prefer filing or linking an issue. Small bug fixes may
  ship with the PR and issue together. Large features require a `#SIP` issue.
  Source: `CONTRIBUTING.md`, Developer Portal guidelines.
- Run `pre-commit run` on staged files before push; matches CI pre-commit
  workflow. Source: `AGENTS.md`, `.github/workflows/pre-commit.yml`.
- UI changes require before/after screenshots or GIFs; docs changes should
  update `docs/` and sometimes `UPDATING.md` for breaking changes. Source:
  `AGENTS.md`, PR template.

## GitHub access path

- Public GitHub REST reads, canonical HTTPS fetches, and authenticated API
  actions succeeded on 2026-09-14. The `{{you.github}}` device login was refreshed
  and verified with `repo`, `read:org`, and `gist` scopes.
- Git transport is independent and working: SSH fetch and exact-lease
  force-push to `git@github.com:{{you.github}}/superset.git` both succeeded.
- Fork exists at `{{you.github}}/superset`; two authored PRs were open at refresh
  time (#43803 and #43806).

## Architecture and ownership map

- **Python backend:** `superset/` — Flask app, SQLAlchemy models, REST APIs
  (`views/api/`), connectors, security (`security_manager`), chart data and
  post-processing.
- **Frontend:** `superset-frontend/src/` — React/TypeScript (explore, dashboard,
  SqlLab). Shared UI: `superset-frontend/packages/superset-ui-core/`.
- **Plugins:** `superset-frontend/plugins/` — chart viz plugins (ECharts,
  pivot, table, etc.).
- **Tests:** `tests/` (Python/integration), frontend Jest under plugin and
  package trees; Playwright for E2E (Cypress deprecated).
- **Docs:** `docs/` (Docusaurus developer/user docs), Developer Portal source
  under `docs/developer_docs`.
- **Packaging:** `pyproject.toml`, `requirements/`, `setup.py`; Node in
  `superset-frontend/package.json`.

## Technology and toolchain map

- Python >= 3.11; Node `^24.16.0` and npm `^11.13.0` for frontend; Docker Compose for local dev
  (`docker-compose.yml`, `Makefile`).
- Dev install: `Makefile` targets (`make install`, `uv pip install -e .`, npm in
  frontend). Validation: `pre-commit run` (black, ruff, mypy, eslint, etc.),
  Python unit tests via pytest, frontend Jest, CI workflows under
  `.github/workflows/` (notably `pre-commit.yml`, `superset-python-unittest.yml`).
- Active refactors (avoid deprecated patterns): no `any` in TS, use
  `@superset-ui/core` not direct antd, Playwright over Cypress, type hints and
  mypy on new Python. Source: `AGENTS.md`.

## PR-history evidence (2026-09-14 refresh)

**Recently merged (representative):**

| PR | Pattern |
| --- | --- |
| #43799, #43794, #43792 | Focused `fix(gtf):` series with tests, small scope |
| #43785 | `chore:` typo fixes in comments only, no behavior change |
| #43780 | `docs:` one-line dead-link fix to GitHub releases |
| #43778 | `fix(themes):` UI fix with behavioral proof |

**Closed-unmerged sample:** not classified in depth at bootstrap; refresh live
state before inferring closure reasons.

**Durable rules from sample:**

- Prefer semantic PR titles and conventional prefixes.
- Docs-only fixes are accepted when narrowly scoped (e.g. dead links).
- Chart/plugin fixes often need frontend tests; backend fixes need pytest.
- Pre-commit on changed files is the local gate before push.
- Shared utilities require caller and adjacent-contract inspection, not only a
  focused unit test. Closed-unmerged #44211 had passing utility tests but was
  withdrawn after a repository-local MCP validation contract showed the
  apparently general fix was intentionally scoped to a boundary adapter.

## Queue policy and refresh triggers

- Target healthy open contributions: **5** (Starfighter default; no published
  per-contributor cap found in CONTRIBUTING — refresh if policy emerges).
- Refresh before every replenishment run and when maintainer guidance changes.

## Unknowns / environment verification

- Frontend dependency installation, the focused Modal Jest suite, changed-file
  oxfmt/oxlint, package declaration build, and root TypeScript check were
  verified during the 2026-09-14 refresh. Full local `make install`, backend,
  and Docker-backed integration tests remain unverified.
- Issue overlap screening is mandatory; many 2026 open bugs already have active
  PRs from other authors.
