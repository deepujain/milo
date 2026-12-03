# Inspect AI bootstrap report

Snapshot: 2026-08-31 (macOS); refreshed 2026-09-20 on this Linux VM

Canonical repository: https://github.com/UKGovernmentBEIS/inspect_ai

## 2026-09-20 refresh (bootstrap-on-host, Linux VM)

- Contributor: `{{you.github}}`; `gh` CLI authenticated on this host (token scopes:
  gist, read:org, repo). Authenticated live GitHub reads/writes verified; the
  2026-08-31 "gh auth invalid" state no longer applies.
- Working checkout: `~/workspace/inspect_ai` (origin `{{you.github}}/inspect_ai`,
  upstream remote `UKGovernmentBEIS/inspect_ai`). Upstream `main` HEAD at sync:
  `ec4dfc6953784dc45b79de3147530c89868c6e26` (2026-09-19T13:10:22Z).
- Toolchain verified on host: Python 3.12.3; `uv` 0.12.17 installed standalone
  at `~/.local/bin/uv` (this host ships no `uv`); GNU make present. The
  contributor validation lanes are `make check` (ruff, mypy) and `make test`
  (pytest). Prove-out completed 2026-09-20 (~17:05Z): `uv venv` OK; `uv pip
  install -e .` OK (`import inspect_ai` reports `0.1.dev7772+gec4dfc695`);
  `ruff check src/inspect_ai` passes ("All checks passed!"); focused pytest
  `tests/dataset`: **152 passed, 1 skipped** (the skip is the legitimately
  conditional HF-dataset test) in 5.91s. Environment limit recorded
  explicitly: `uv pip install -e ".[dev]"` does NOT complete on this host
  because PyPI's simple-index fetch for the dev-extra package
  `aws-bedrock-token-generator` times out after 3 retries (~130s) on both
  pypi.org and a mirror, through this sandbox's egress proxy (workaround:
  core editable install plus requirements-dev.txt minus that package). The
  mypy lane has not been run here; prove it during the first real
  contribution.
- Queue target: 5 open authored PRs (Starfighter default; no user-confirmed project
  override exists for inspect_ai as of 2026-09-20). Upstream removed the former
  per-author cap in `cf70b2404`; the accepted-issue / qualified-contributor
  gate (`.github/qualified.yml`) remains. {{you.github}} (id 406777) is not listed
  in `.github/qualified.yml` (verified live 2026-09-20), so non-qualified
  contributor rules apply: an `accepted` issue is required before coding,
  except for trivial docs-only fixes.
- Open authored PRs at refresh: 1 (#5485 "docs: fix stale internal links",
  non-draft, MERGEABLE, 0 behind main, all CI green, REVIEW_REQUIRED).
  Departed since 2026-09-04: #5174 and #5181 merged 2026-09-03; #5195 merged
  2026-09-09; #4950 closed without merge 2026-09-10 by dragonstyle as
  policy-blocked (bridge tracking must not parse Claude Code billing headers).

## Observed contribution contract

- The local clone uses `origin` at the contributor fork and tracks upstream
  `main` (observed with `git -C ~/workspace/inspect_ai remote -v` and the
  API compare of the PR base against upstream main).
- The current local policy requires a maintainer-`accepted` issue for every
  non-trivial external PR unless the contributor is on
  `.github/qualified.yml`; deferred issues and duplicate PRs are excluded.
  A docs-only typo/link fix under 25 changed lines is the explicit exception.
  Source: [AGENTS.md](../../../../inspect_ai/AGENTS.md) and
  [CONTRIBUTING.md](../../../../inspect_ai/CONTRIBUTING.md).
- Before an upstream PR: validate with `make check` and `make test`, use the
  upstream PR template, disclose agent involvement, and perform a fresh-context
  strong-model review for non-trivial changes. Source:
  [AGENTS.md](../../../../inspect_ai/AGENTS.md).

## GitHub access path (updated 2026-09-20)

- Local `gh` authentication for `{{you.github}}` is valid on this VM (token scopes:
  gist, read:org, repo). Live repository, issue, PR, and CI reads verified
  2026-09-20; branch push and PR creation are available through the same
  authenticated path per the skill's GitHub access ladder.
- Refresh before any sweep: confirm `gh auth status` still reports {{you.github}}
  and the token still carries `repo` scope.

## Architecture and ownership map

- Python package source lives under `src/inspect_ai`; the public CLI command
  `inspect` resolves to `inspect_ai._cli.main:main`.
- Tests are under `tests`; primary documentation and developer design notes are
  under `docs` and `design`.
- The viewer is a TypeScript/React submodule at
  `src/inspect_ai/_view/ts-mono`; shipped assets are `src/inspect_ai/_view/dist`.
  Viewer changes can require schema/types regeneration and built assets.
- Sandbox tools are separately documented under `src/inspect_sandbox_tools`.
  Path-handling code must retain `s3://`, `file://`, and local-path support.
  Sources: [README.md](../../../../inspect_ai/README.md),
  [pyproject.toml](../../../../inspect_ai/pyproject.toml), and
  [AGENTS.md](../../../../inspect_ai/AGENTS.md).

## Technology and toolchain map

- Python >= 3.10; setuptools build backend; dependencies are source-managed in
  `requirements*.txt`, with `uv.lock` as reproducible resolution.
- Standard development setup is `pip install -e ".[dev]"` or
  `uv sync --extra dev`; optional hooks are installed with `make hooks`.
- `make check` runs Ruff, formatting, mypy, and the suppression gate;
  `make test` runs pytest. Async tests use anyio; do not use
  `pytest.mark.asyncio`.
- Docs render with Quarto when the documentation surface changes.
  Sources: [CONTRIBUTING.md](../../../../inspect_ai/CONTRIBUTING.md),
  [Makefile](../../../../inspect_ai/Makefile), [pyproject.toml](../../../../inspect_ai/pyproject.toml),
  and [AGENTS.md](../../../../inspect_ai/AGENTS.md).

## Observed project conventions

- Preserve public contract and serialized/log compatibility deliberately;
  model, provider, CLI, scoring, persistence, and sandbox changes need focused
  behavior-level proof beyond a broad suite.
- Use strict typing, Google-style public docstrings, context-rich errors, and
  adjacent existing tests. Do not introduce suppression comments without
  maintainer approval and ledger update.
- User-visible product changes require one concise `CHANGELOG.md` entry under
  `## Unreleased`; test-only/build-only work does not.
- Recent local merged commits use concise outcome-oriented titles, for example
  `fix(scorer): fall back to full match... (#4829)` and
  `fix(agent/bridge): preserve Anthropic system block boundaries (#4893)`.
  Sources: [AGENTS.md](../../../../inspect_ai/AGENTS.md) and local `main` history
  at commit `253d38f25`.

## PR-history evidence and limits

- Public GitHub search indexed 103 open and 3,666 closed PRs in a recent cached
  snapshot, including focused fixes and qualified contributor work. This is
  context only, not current sweep state.
- No representative closed-unmerged PR classification was possible without
  authenticated live GitHub reads. Do not infer closure reasons from status.

## Queue policy and refresh triggers

- Queue target: 5 open authored PRs (Starfighter default; no user-confirmed project
  override exists for inspect_ai as of 2026-09-20); see
  [queue-policy.md](queue-policy.md). The 2026-09-03 entry that set the target
  to 4 was a local inference, not a user-confirmed override, so this run
  follows the Starfighter default of 5.
- Refresh this report before choosing an issue, creating a PR, or relying on
  contributor tier, open-PR count, labels, CI, review state, or policy details.
