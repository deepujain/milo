# LiteLLM bootstrap report

Snapshot: 2026-11-20 UTC, `main` at `7865f473435cffc2e666168e1a3fa6a269d5fa3d`
(committed 2026-11-20T00:06:46Z)
Canonical repository: https://github.com/BerriAI/litellm

Read through authenticated `gh` as the contributor account (token auth, HTTPS). No clone was
made and no upstream command was executed. Files were read from `main` with the
contents and git-tree APIs; scratch copies live under `.ws-tmp/litellm/` in the
Starfighter checkout and are not part of the library.

## Observed contribution contract

- Identity: default branch `main`, 3,126,853 KB repository, MIT `LICENSE` with
  an exception for `litellm/enterprise/` (`LICENSE.md` there). Description:
  "The fastest, litest AI Gateway. Rust core with Python SDK." Package version
  1.112.0 (`pyproject.toml`). Release lines exist as branches:
  `lts/1.108.x`, `stable/1.106.x`, `stable/1.109.x`, `stable/1.110.x`, `rc/1.111.0` (seen as
  PR bases in the merged sample).
- [`.github/CONTRIBUTING.md`](https://github.com/BerriAI/litellm/blob/7865f473435cffc2e666168e1a3fa6a269d5fa3d/.github/CONTRIBUTING.md):
  sign the CLA (cla-assistant); keep scope to one problem; prove the change end
  to end against a live proxy (commands and output, Before at the merge base and
  After at the tip, real provider calls, `pytest` does not count); proxy PRs
  need at least one mocked test in `tests/unit/`; `make lint` and the tests that
  cover the change must pass; UI PRs need `npm run build` and `npm run test`.
  Provider rules: preserve explicit `0.0` prices, reuse existing machinery, bill
  new usage fields from the usage object, keep each endpoint's public schema.
  Commits and PR titles follow Conventional Commits; fork branches may have any
  name. Help channels: Discord, Slack `#pr-review`, email.
- [`AGENTS.md`](https://github.com/BerriAI/litellm/blob/7865f473435cffc2e666168e1a3fa6a269d5fa3d/AGENTS.md)
  (about 23 KB, directed at coding agents): comments only when essential;
  meaningful mutation-resistant tests; read each directory's `AGENTS.md`;
  target the default branch (`python3 litellm/scripts/default_branch.py --branch`);
  follow the PR template's HTML comments; human-sounding prose with no emojis, no
  em dash, few `;` and `:`, no bullet lists unless needed; GitHub comments are
  15 to 25 words; no `Co-Authored-By` or AI attribution; no customer names; no
  `/` in branch names; the live-proof rules for translation and cost fixes; the
  QA proxy command; the five lint gates and `ANY_CAPS`; strict typing and
  immutability conventions; Prisma migrations change schema only; CI downloads
  pinned and checksummed. It tells agents to "commit and push your work when
  you're done without asking" and to verify required CI, coverage and bot reviews
  before requesting a maintainer.
- [`.github/PULL_REQUEST_TEMPLATE/general.md`](https://github.com/BerriAI/litellm/blob/7865f473435cffc2e666168e1a3fa6a269d5fa3d/.github/PULL_REQUEST_TEMPLATE/general.md):
  author-written "Handwritten 1-3 sentence description" (agents leave the
  placeholder), then a collapsed `Details` block with TLDR, Before and After
  User Flow, Relevant issues, Affected release, Linear ticket, checklist,
  Screenshots / Proof of Fix, Type, Caveats, QA runbook and Final Attestation.
  `rust.md` is a second template for Rust changes (not read).
- [`.github/SECURITY.md`](https://github.com/BerriAI/litellm/blob/7865f473435cffc2e666168e1a3fa6a269d5fa3d/.github/SECURITY.md):
  report through the VDP form (HackerOne); new draft GHSAs are closed as of
  2026-11-11.
- [`.github/CODEOWNERS`](https://github.com/BerriAI/litellm/blob/7865f473435cffc2e666168e1a3fa6a269d5fa3d/.github/CODEOWNERS):
  the cost map, its backup and `cost_map_pins.json` belong to four maintainers;
  Helm and Terraform to `@yassin-berriai`; `zizmor.yml` to `@yuneng-berri`.
- Contributor cap: none stated in `CONTRIBUTING.md`, `AGENTS.md` or the
  template. Search counts at the snapshot: 3,829 open PRs, 21,514 merged,
  11,909 closed unmerged. the contributor account has authored 0 PRs and 0 issues.
- Contributors in the sample describe a self-imposed "open-PR slot" limit
  (#51808, #52119, #51137, #49404 were closed "to free an open-PR slot"). No
  upstream rule was found behind it.

## GitHub access path

- `gh auth status`: logged in as the contributor account (`GH_TOKEN`, plus a keyring entry),
  HTTPS git protocol, scopes `gist`, `read:org`, `read:project`, `repo`,
  `workflow`. Reads succeeded: repo view, contents, git tree, rulesets and ruleset
  details, check runs, PR and issue lists, PR comments, timelines, search.
- `gh repo view` reports `viewerPermission: READ`; a contributor fork does not
  exist (404), so no fork. `actions/permissions/fork-pr-contributor-approval`
  returned 403 (needs repository admin).
- No push, fork, PR, comment, label, review, CLA click-through or assignment was
  made. Push transport was not probed. Connector and MCP GitHub tools were not
  used.

## Architecture and ownership map

- Entry points: SDK `litellm/main.py` and `litellm/utils.py`; router
  (`router.py`, `router_core.py`, `router_core/`, `router_strategy/`,
  `router_rust/`); provider layer `litellm/llms/<provider>/` with
  `llms/custom_httpx/` for shared HTTP handling; proxy `litellm/proxy/`
  (`proxy_server.py`, `auth/`, management endpoints, `mcp_server/`,
  `rust_forward/`, `proxy_cli.py`); cost accounting `cost_calculator.py` and
  `litellm_core_utils/llm_cost_calc/`; endpoint modules `responses/`, `messages/`,
  `embeddings/`, `images/`, `realtime_api/`, `batches/` and others; callbacks
  under `integrations/`; Admin UI `litellm/ui/litellm-dashboard/`; database
  schema `litellm/schema.prisma` with migrations in `litellm/proxy-extras/`;
  Rust workspace `litellm/rust/crates/*` plus `rust_bridge/` and
  `runtime/gateway/`. Source: root `ls` and the git tree at the snapshot.
- Boundaries (stated): `litellm/proxy/AGENTS.md` keeps routes, auth and
  middleware ignorant of Rust forwarding; `litellm/litellm_core_utils/AGENTS.md`
  governs compat names and the cost-map loader (fetch and parse run in Rust);
  `litellm/rust/AGENTS.md` sets Rust rules (redaction, tracing, string enums,
  errors, Python boundary) and says to keep Python compatibility in the
  `python-compat` crate. 20,049 tree entries; 233 under `litellm/enterprise/`.
- Tests: `tests/unit` (in process, no network, mirrors `litellm/`),
  `tests/integration` (scripted upstream), `tests/e2e` (real credentials),
  `tests/e2e_harness`, `tests/code_coverage_tests`, `tests/typing`,
  `tests/benchmarks`. `tests/unit/AGENTS.md` and `tests/AGENTS.md` describe
  mutation-sensitive, cheap, human-readable tests.
- Inferred, not verified: the Rust core and Python code are mid-migration
  (many PRs in the sample move logic to Rust or add Rust types). Re-read the
  nearest `AGENTS.md` for the directory before assuming where logic lives.

## Design, coding, and testing conventions

- Stated: Google Python style, line length 120, `ruff` format and lint,
  `basedpyright`, import-safety and circular-import checks, five budgeted lint
  gates (`ruff_strict_gate.py`, `type_discipline_gate.py`,
  `test_quality_gate.py`, `openapi_docs_gate.py`, `type_check_gate.py`) that
  forbid any rule's count growing past the merge base; `ANY_CAPS` fixed cap on
  `Any`; `LIT001` immutability, `LIT009` no `# type: ignore`, `LIT010`
  `: Final`, `LIT011` no parameter rebinding, `LIT012` `ReadOnly` TypedDict
  fields, `LIT014` single-clause comprehensions, `LIT015` frozen pydantic
  models.
- Observed in merged PRs: titles are lowercase-subject Conventional Commits with
  a scope (`fix(bedrock):`, `fix(responses):`, `fix(proxy):`), usually naming
  the exact failing behavior; `!` appears on a few behavior-changing PRs
  (#52787, #52474, #52132, #52083, #51838, #51834).
  Outside-author bodies (#52259, #52124) fill the handwritten section and follow
  the TLDR and User Flow structure, each with a two-line to four-file diff.

## Technology and toolchain map

- Languages: Python `>=3.10,<3.16`, Rust, TypeScript (dashboard), some Bun scripts
  for repository automation. Package manager `uv` (`uv.lock`); build and test via
  `Makefile` (`install-dev`, `install-proxy-dev`, `install-test-deps`,
  `install-hooks`, `format`, `lint`, `check`, `test-unit-*`, `test-integration`,
  `test-llm-translation`).
- Containers: `docker build -f litellm/deploy/docker/Dockerfile`; Helm and
  Terraform under `litellm/deploy/`.
- Not executed here: every command above.

## Check cycle

- PR check runs on #52527 (a merged outside PR) at head
  `330c895cd2d8cfc485188e955efccab4b29b7973`, read on 2026-11-20: `lint passed`,
  `lint plan`, `lint-runtime`, `typecheck`, `cost-map-guard`, `spend-logs-guard`,
  `zizmor`, `osv-scan`, `secret-scan`, `smoke passed`, `rust-bridge`,
  `smoke-rust-bridge`, `unit passed` and its shards (`core-auth-request`,
  `core-auth-spend`, `core-logging-request-path`, `core-management-cost`,
  `core-router`, `core-router-core`, `core-router-retries`, `core-utils-route`,
  `py3.10`, `py3.13`, `all-extras-py3.13`, `changed-tests`), `ui`, `ui-unit`,
  `dashboard-build`, `python`, `gofmt, vet, build, test`, `Validate PR title`,
  `Cursor Bugbot`, `Veria AI - PR Review` (neutral) and status `license/cla`.
  Skipped by path: `ci-coverage`, `code-quality`, `docs`, `e2e-harness`, `helm`,
  `semgrep`, `windows-sdk`, `ui-api-types`, `proxy-build-from-pip`, compatibility
  matrices.
- Workflows seen in `.github/workflows/`: `test-unit.yml` (name `unit`),
  `test-linting.yml`, `test-merge-smoke.yml`, `cost-map-guard.yml`,
  `spend-logs-guard.yml`, `zizmor.yml`, `conventional-commits.yml`,
  `guard-fork-dependencies.yml`, `check-schema-sync.yml`, `codspeed.yml`,
  `e2e_record_replay.yml`, `test-integration.yml`, `test-rust*.yml`,
  `stale.yml` (90 days then 7), `issue_classifier.yml`,
  `duplicate_issue_check.yml`, `auto-close-duplicates.yml`,
  `issue_fixed_comment.yml` (closes superseded PRs). `.github/AGENTS.md` says not
  to duplicate integration groups outside `test-integration.yml` and to list
  uncovered tests in `ci-coverage-allowlist.yml`.
- Rulesets (read): `guard-main` (active, default branch): one approving review,
  code-owner review required, required contexts `lint passed`, `smoke passed`,
  `cost-map-guard`, `unit passed`, `spend-logs-guard`, `zizmor`, no strict
  up-to-date requirement; `main-merge` (active): squash only, one approval;
  `Protect Sensitive Files` and `Protect dot directories` (active): extra team
  approvals for `.github/**`, `uv.lock`, `pyproject.toml`, `package*.json`,
  migrations, and `.claude/.vscode/.cursor`; `Merging into Main Ruleset`
  (disabled); tag and release-branch guards.
- Bot reviewers on merged PRs: `veria-ai` (security summary), `greptile-apps`
  (triggered by a maintainer's `@greptileai` comment), `cursor` Bugbot
  (triggered by `bugbot run`), `codecov`, `codspeed`, `CLAassistant`. A
  first-time contributor's workflows are held for maintainer approval
  (#51557 comment).

## Merged PR patterns

- Of the 80 most recent merged PRs (2026-11-19), 70 target `main`; the rest
  target release lines. 4 of 80 came from fork branches (all by `kenneth-berri`,
  whose handle follows the `-berri` convention seen on maintainers).
- Of the 600 most recent merged PRs (2026-11-13 to 2026-11-19), 65 have authors
  without a `-berri` handle and not `app/` or `[bot]` accounts (association not
  read). Examples: #52527 (`chuckiihub`), #52504 (`quietjules`), #52295
  (`Ayushshuklai`), #52259 (`AaronHowell`), #52124 (`norkelbyte`), #52032
  (`vanshsingh3711-wq`), #52012 (`vikashmaddi-sarvam`). Most were merged by
  `mateo-berri`, otherwise `kerry-berri` or `kenneth-berri`, within 0 to 3 days of opening.
  Several of those authors repeatedly send `lts/1.108.x` backports (`zoveki`,
  `mika-lt`, `paveln83`, `norkelbyte`); `AGENTS.md` does not mention them.
- Review shape (#52259, #52124): bot comments (Veria, Greptile, Bugbot, Codecov,
  CodSpeed), maintainer comments that only re-trigger bots, then a single
  maintainer `APPROVED` review ("LGTM"). #52259 drew many maintainer bot re-trigger
  comments over about 16 hours before approval.
- Maintainer PRs are narrow and name the exact failing behavior; Devin bot PRs
  handle many cost-map rows and test-fixture fixes.

## Closed-unmerged PR patterns

- 951 PRs created since 2026-10-20 were closed unmerged (search count).
  Closure reasons read for 16 outside PRs:
  - Superseded by a maintainer fix (`litellm:superseded` bot comment, closed by
    `github-actions[bot]`): #52846 (fixed by #52930), #52827 (#52972), #51557
    (#52959), #52417 (#52904), #52309 (#52385), #52270 (#52331), #49416 (#52449).
    Each had a CLA pass and a clean Veria review; the cause is timing, not defects.
  - Duplicate, closed by the author after a pointer to an earlier PR: #52632 and
    #52613 (#52553), #52479 (#52475).
  - Closed by the author "to free an open-PR slot", branch kept: #51808, #52119,
    #51137, #49404.
  - Closed to split: #52498.
  - Superseded by a Devin PR: #52391.
- Unread, so unknown: the reasons for the other roughly 930 closures.

## Rules for the project skill

- Check that no maintainer or other PR has fixed or is fixing the issue (issue
  timeline, linked PRs, title and path searches) immediately before starting and
  before publishing; recent issues are the most likely to be superseded.
- Treat live-proof capability and provider credentials as a precondition for any
  behavior-changing PR; otherwise limit to docs, CI, tests or mechanical changes.
- Do not touch cost-map rows, `uv.lock`, any `pyproject.toml` dependency list,
  `.github/**`, migrations or `litellm/enterprise/` without the user's decision.
- Fill the handwritten PR section under the user's standing authorship
  authorization (see the adapter); never claim role, sign or mention the user
  in PR prose; no em dash anywhere in outbound text.
- Expect maintainer-triggered bot reviews and a first-contribution CI approval
  wait; do not request them without the user's decision.

## Unknowns and refresh triggers

- Whether the contributor account has signed the CLA; whether workflows need approval for
  this account on the first PR.
- Whether any live per-author open-PR cap exists; none was found. Recheck
  `CONTRIBUTING.md`, `AGENTS.md`, `.github/` and `litellm/scripts` before
  publication.
- Whether upstream commands run on this host (`uv`, Python 3.10 to 3.15, Rust
  toolchain, network for dependency sync) and whether provider credentials are
  available for live proof.
- Contents of `.github/PULL_REQUEST_TEMPLATE/rust.md`, `ISSUE_TEMPLATE/*.yml`,
  `litellm/rust/.agents/skills/*` and the other `AGENTS.md` files not read.
- Closure causes of most closed-unmerged PRs; the size of the first-time
  contributor pool whose CI waits for approval.
- Refresh when `CONTRIBUTING.md`, `AGENTS.md`, the PR template, the `guard-main`
  ruleset, `test-unit.yml`, `test-linting.yml` or the bot set changes, or when a
  maintainer states a contributor cap.
