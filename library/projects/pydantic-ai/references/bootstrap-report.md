# Pydantic AI bootstrap report

Snapshot: 2026-11-19 UTC, `main` at `4df9988f5e54fac97223c0ad989400d04ca3b766`
Canonical repository: https://github.com/pydantic/pydantic-ai

Read through authenticated `gh` as the contributor account (token auth, HTTPS). No clone was
made and no upstream command was executed. Source files read from `main` via the
contents API are the evidence below.

## Observed contribution contract

- Identity: default branch `main`, MIT license, description "How Python does AI.
  Agents, realtime voice, image generation, embeddings." (`gh repo view`).
- [`CONTRIBUTING.md`](https://github.com/pydantic/pydantic-ai/blob/4df9988f5e54fac97223c0ad989400d04ca3b766/CONTRIBUTING.md):
  a small maintainer team sets its own priorities. Trivial fixes (typos, broken
  links, small doc improvements, obvious one-line fixes) need no issue. Bug fixes
  that could go more than one way need an issue with a minimal reproducible
  example first. Features and API changes need an issue, a plan, and a
  maintainer's agreement and assignment before a PR; "unassigned PRs may be
  auto-closed". Capabilities usually belong in Pydantic AI Harness. Maintainers
  may rewrite or supersede contributed code, ask contributors not to chase CI,
  bot comments or rebases on unaligned PRs, forbid force-pushing open PRs, and
  point to `#pydantic-ai` on Pydantic Slack for status. New-model thresholds are
  listed under "Rules for adding new models".
- [`AGENTS.md`](https://github.com/pydantic/pydantic-ai/blob/4df9988f5e54fac97223c0ad989400d04ca3b766/AGENTS.md)
  (identical to `CLAUDE.md`): agents serve the project first; gather context,
  confirm the task is ready for implementation, and steer users toward an issue,
  proposal or `PLAN.md` PR when it is not. Bug fixes are the narrowest
  change. No `Co-Authored-By` AI trailer. Do not run repository-wide pyright,
  pytest or coverage locally; CI runs them. Read `agent_docs/index.md` and the
  directory `AGENTS.md` files.
- [`.github/pull_request_template.md`](https://github.com/pydantic/pydantic-ai/blob/4df9988f5e54fac97223c0ad989400d04ca3b766/.github/pull_request_template.md):
  `Closes #<issue>`, three-item checklist (no breaking change, compatibility
  impact handling, changelog-fit title).
- No `SECURITY.md` at the repository root (404 at the snapshot); `AGENTS.md` and
  `THREAT_MODEL.md` carry the security model. Confirm the private reporting
  channel from the repository's Security tab before any vulnerability work.
- No CLA, DCO or signed-commit requirement found in the files above. Unverified
  rather than absent.
- Contributor cap: none stated. Open PRs at the snapshot: 507; open PRs by
  the contributor account: 0; all PRs by the contributor account: 0 (search API).

## GitHub access path

- `gh auth status`: logged in to github.com as the contributor account, HTTPS git protocol.
  Reads succeeded: repo view, contents, PR and issue search, workflow files,
  rulesets list, PR view comments.
- Denied or unreadable: `GET /repos/.../branches/main/protection` returned 404
  (no classic branch protection); `SECURITY.md` and `.agents/AGENTS.md` returned
  404.
- Secondary rate limit: three issue-search calls near the end of the scan
  returned HTTP 403 ("secondary rate limit"). Nothing was retried. Facts
  that depend on those searches are marked unknown.
- No push, fork, PR, comment, label, review or assignment was made. Push
  transport and the user's fork were not probed (bootstrap is local only).
- Connector or MCP GitHub tools were not used.

## Architecture and ownership map

- Entry points: library API `pydantic_ai_slim/pydantic_ai/` (`Agent`, models,
  providers, profiles, capabilities, toolsets, UI adapters, durable execution);
  `pydantic_graph/` powers the agent loop; `pydantic_evals/`; `clai/` CLI and
  web UI; harness `src/pydantic_ai_harness/`; terminal client
  `src/pydantic_ai_pax/` with its deprecated `src/pydantic_clai2/`.
  Source: root `AGENTS.md` "Repository structure".
- Boundaries: slim package keeps minimal dependencies with optional extras per
  provider or integration. Per-directory `AGENTS.md` files exist for docs,
  models (with Anthropic and OpenAI sub-guides), providers, profiles,
  capabilities, durable_exec, toolsets, native_tools, realtime, ui, harness,
  and tests. Topic guides live in `agent_docs/` (API design, complexity,
  concurrency, documentation, message history and caching, provider adapters,
  slim architecture, simplification).
- Interfaces and state: public API governed by `docs/version-policy.md` and the
  `.github/api-compatibility-allowlist.json` plus waiver files; docs routes by
  `docs/navigation.yml` (`tests/test_docs_navigation.py` enforces coverage).
- Ownership: `.github/CODEOWNERS` assigns `pyproject.toml`, `uv.lock`, `Makefile`,
  pre-commit config and `.github/` to named maintainers and durable-exec paths to
  two others. Review is requested, not required by a ruleset.

## Design, coding, and testing conventions

- Stated: `agent_docs/index.md` is a rule list distilled from review patterns:
  keep changes focused; centralize validation; no single-use helpers except
  dispatch arms, pipeline passes and complexity helpers; `isinstance` over
  `hasattr`; literal types; no `# type: ignore` shortcuts; `ModelRetry` for
  recoverable tool errors; imports at top; avoid `# pragma: no cover`; profiles
  in `profiles/{provider}.py`; update dependencies with `uv`.
- Stated testing guidance in `tests/AGENTS.md`: recorded cassettes with
  `cassetter`, inline snapshots, cheap tests, no real waits, each cassette recorded
  by its own test, both sides of a profile flag tested.
- Observed in merged PRs: titles are imperative sentences with backticked
  identifiers and no `fix:` prefix (for example #13905 and #13929), except
  `[complexity]` cluster prefixes on maintainer PRs. Some outside PRs use
  `fix:` titles (#13922, #13935); both were closed by `PR Guard`, not for the title.

## Technology and toolchain map

- Python `>=3.11` (`pyproject.toml` `requires-python`), CI up to 3.15; `uv`
  `>=0.9.25`; `ruff` format and lint; `pyright` (pyright-rs fast path in CI) and
  `mypy`; `pytest`, `inline-snapshot`, `cassetter`; `pre-commit`; docs published by
  `pydantic/unified-docs`; `logfire` instrumentation.
- Commands (`Makefile`): `make install`, `format`, `lint`, `typecheck`,
  `typecheck-changed`, `test`, `testcov`, `update-examples`, `update-vcr-tests`,
  optional `integration-*` targets (Docker or clusters) for harness lanes.
- Not executed here: every command above.

## Check cycle

- `ci.yml` (on `pull_request`, `push` to `main`, `merge_group`): `classify
  changes` computes path classes (content-only, docs-changed, clai2-only,
  harness-only); `quality checks`, `cognitive complexity`, `mypy`, docs jobs,
  the `test` matrix, `test-all-extras`, `test-durable-exec`,
  `test-lowest-versions`, `test-temporal-latest`, `test-examples`,
  `test-fastmcp-3`, harness integration lanes, `coverage`, and the aggregate
  `check` (`re-actors/alls-green` with path-dependent allowed skips). A push to a
  PR cancels the prior run. The merge queue runs the full matrix.
- Other PR workflows: `pr-guard.yml` (Duplicate & Issue-Link Guard),
  `pr-gates.yml` (`Gate: compatibility waiver labeled`),
  `pr-review-gates.yml` (`Gate: clean douwebot approval`, size-dependent),
  `pr-review-checks.yml`, `protect-github-dir.yml` (`.github Directory Guard`),
  `bots.yml` (douwebot, label driven), `pydantic-ai-pr-review` (`CI Review`).
  `.github/workflows/AGENTS.md` says `CI Review` runs after CI passes on a head a
  write-access user approves or that carries `final-review`; `douwebot` is the
  fork-capable review, only on a maintainer-applied label.
- Required contexts: the `main` ruleset (`25652962`, active) exists. Its required
  checks were not read. Unknown.

## Merged PR patterns

- Of the 40 most recently updated merged PRs (2026-11-17 to 2026-11-19), nearly
  all were by the maintainer team (`dsfaccini`, `mpfaffenberger`, `adtyavrdhn`,
  `DouweM`) or their bots (`pydanty[bot]`, `montybot-pydantic[bot]`,
  dependabot). The API reports most as `CONTRIBUTOR`, so association alone does
  not identify maintainers.
- Outside authors still merge: a search over 2026-09-19 to 2026-11-19 excluding
  the four handles and common bots returned 188 merged PRs, including
  #13584 (`tbille`), #13555 (`NickAnthony`), #12750 (`bwentzel`), #12767
  (`gouyu-hou`). The set also holds other maintainers (`dmontagu`, `Kludex`),
  so it overstates outside acceptance. Whether each had a maintainer-assigned
  issue was not checked.
- Maintainer PRs are narrow, tested and name the exact failing behavior in the
  title, for example #13905 (IPv6 literal in `Host` header) and #13929.

## Closed-unmerged PR patterns

- Closed by `PR Guard` for an unassigned issue: #13999, #13922, #13896, #13831
  (comment text: "please wait to be assigned before opening a PR").
- Closed by `PR Guard` for no closing-issue link: #13935, #13871.
- Duplicate fix: #13889, #13890, #13896 all addressed the IPv6 `Host` bracket
  bug that the maintainer's #13905 later merged. Closure cause of #13889 and
  #13890 was not read; #13896's is the guard comment above.
- #14040, #14020, #14012, #13829, #13802 were closed unmerged on 2026-11-18/19
  with Macroscope approvals. The closure reason was not read: unknown.

## Rules for the project skill

- Treat an assigned issue (or a docs-only/trivial scope) as a hard precondition
  for any PR. Never open a PR against an unassigned issue.
- Keep fixes minimal and reproduce-then-fix; do not widen to siblings.
- Read `agent_docs/` and directory `AGENTS.md` files before editing.
- Never force-push; never add AI co-author trailers; titles are backticked
  imperative sentences.
- Do not run repository-wide typecheck, tests or coverage locally.

## Unknowns and refresh triggers

- Required status contexts and rulesets on `main`; recheck with a token that can
  read rulesets before reporting RFM.
- Number of open unassigned, maintainer-engaged issues suitable for Launch;
  the final issue searches were rate limited. Recheck at Launch time.
- Live per-author PR cap, CLA, DCO or signature rule: none found; recheck
  `CONTRIBUTING.md`, `AGENTS.md` and `.github/` before publication.
- Closure causes of #14040, #14020, #14012, #13829, #13802, #13889, #13890.
- Whether upstream commands run on this host (`uv`, Python versions, network
  access for dependency sync and cassette recording).
- Refresh when `CONTRIBUTING.md`, `AGENTS.md`, `pr-guard.yml`, `ci.yml` or the
  `main` ruleset changes, or when a maintainer states a contributor cap.
