# OpenAI Agents Python SDK bootstrap report

Snapshot: 2026-11-19 UTC, `main` at `91fb508a8931016efa793b033147d08cd20308cf`
(committed 2026-11-18T17:55:00Z)
Canonical repository: https://github.com/openai/openai-agents-python

Read through authenticated `gh` as the contributor account (token auth, HTTPS). No clone was
made and no upstream command was executed. Files read from `main` through the
contents API are the evidence below.

## Observed contribution contract

- Identity: default branch `main`, MIT license, Python, description "A
  lightweight, powerful framework for multi-agent workflows" (`gh repo view`).
  Not a fork.
- [`CONTRIBUTING.md`](https://github.com/openai/openai-agents-python/blob/91fb508a8931016efa793b033147d08cd20308cf/CONTRIBUTING.md):
  "Pull requests are limited to repository collaborators. We do not accept
  pull requests from non-collaborators, including documentation or example
  changes." Non-collaborators open an issue with version, expected and actual
  behavior and a sanitized reproduction. Vulnerabilities go through
  `SECURITY.md`. Development instructions are for maintainers and
  collaborators: `uv`, `make sync`, `uv run`, Git on `PATH`, focused changes,
  regression tests, the PR template, `AGENTS.md` testing gates. It also defines
  five criteria for tracing-integration listings (released support, setup
  guide, compatibility evidence, independent use, maintenance owner) and
  requires an issue before a listing change. A security checklist covers
  credentials, dependencies and downloaded tools, and CI permissions.
- History of the rule: `faf10fda7` (2026-09-11, align repository security and
  contributor guidance), `cc1493686` (2026-09-23, clarify collaborator-only
  pull request policy), `0438b09f6` (2026-09-24, tracing listing criteria),
  `7968d7a0b` (2026-10-04, Git system requirement).
- [`AGENTS.md`](https://github.com/openai/openai-agents-python/blob/91fb508a8931016efa793b033147d08cd20308cf/AGENTS.md)
  (identical to `CLAUDE.md`, 106 lines): agent work stays in the current
  checkout, branches and worktrees need approval, commit only when authorized,
  "Never push, open a PR, or otherwise mutate GitHub". Mandatory skill routing
  to `.agents/skills/` (`implementation-strategy`,
  `implementation-final-review`, `code-change-verification`,
  `openai-knowledge`, `pr-draft-summary`, `release-candidate-prep`).
  Scope and compatibility rules, a code review rules table (scope, findings,
  contract coverage, lifecycle, tests, readiness), a security checklist, doc
  release timing and verification tiers, runtime reference routing, and
  testing guidance.
- [`.github/PULL_REQUEST_TEMPLATE/pull_request_template.md`](https://github.com/openai/openai-agents-python/blob/91fb508a8931016efa793b033147d08cd20308cf/.github/PULL_REQUEST_TEMPLATE/pull_request_template.md):
  Summary, Test plan, Issue number, four checks (tests added, ran
  `.agents/skills/code-change-verification/scripts/run.sh`, all verification
  passes, `/review` if using Codex).
- [`SECURITY.md`](https://github.com/openai/openai-agents-python/blob/91fb508a8931016efa793b033147d08cd20308cf/SECURITY.md):
  private reports through OpenAI's Coordinated Vulnerability Disclosure
  Policy, never public issues or PRs; defines scope and trust boundaries.
- Issue templates: `bug_report.md`, `feature_request.md`, `model_provider.md`,
  `question.md`. Labels include `good first issue`, `needs-more-info`, and
  `feature:*` areas.
- No CLA, DCO or signed-commit requirement found in the files read.
  Unverified rather than absent.
- Contributor cap: none stated for collaborators. Open PRs at the snapshot: 9;
  open issues: 31 (search API, which counts issues and PRs separately); all PRs
  by the contributor account: 0.

## GitHub access path

- `gh auth status`: logged in to github.com as the contributor account, HTTPS git protocol.
  Reads succeeded: repo view, contents, commits, workflows, PR and issue
  listings and comments, labels, branch metadata.
- `gh api repos/openai/openai-agents-python --jq .permissions` returned
  `{"admin":false,"maintain":false,"pull":true,"push":false,"triage":false}`.
  The collaborator permission endpoint returned 403 ("Must have push access
  to view collaborator permission"). The user is therefore not a collaborator
  and cannot push or open a PR.
- Denied: `collaborators/<login>/permission` (403). Branch `main` reports
  `protected: true`; its required contexts were not read.
- No push, fork, PR, comment, label, review, issue or assignment was made.
  Push transport and the user's fork were not probed. A request for broader
  network access was not approved and was not needed; `gh` worked inside the
  sandbox allowlist.
- Connector or MCP GitHub tools were not used.

## Architecture and ownership map

- Entry points: library package `src/agents/` (`Agent` in `agent.py`, runner in
  `run.py` with helpers in `run_internal/`, `run_state.py`, `tool.py`,
  `handoffs/`, `guardrail.py`, `tool_guardrails.py`, `lifecycle.py`,
  `retry.py`, `usage.py`). Source: directory listing of `src/agents` at the
  snapshot and `AGENTS.md` "Runtime reference routing".
- Boundaries: `models/` (providers), `mcp/`, `memory/` (sessions), `tracing/`,
  `realtime/`, `voice/`, `sandbox/`, `extensions/`, `testing/` (scripted test
  doubles). Boundary contracts are written down in `.agents/references/`:
  agent and run context, runner lifecycle, run items, schemas, tool execution
  and identity, local MCP lifecycle, model providers, conversation state,
  session persistence, `RunState` schema, tracing, Realtime and voice, and
  sandbox runtime.
- Interfaces and state: released public API is frozen per release in a manifest
  checked by `make check-released-api-contract VERSION=<v>` and
  `tests/fixtures/released_api_contract_policy.json` (`tests/README.md`).
  `RunState` and session storage are durable boundaries with historical
  fixtures.
- Ownership: `.github/CODEOWNERS` is `* @seratch @rm-openai @openai/sdks-team`.
  Releases are automated (`release-please`, `release-candidate`, `publish`
  workflows; `.github/RELEASING.md`).

## Design, coding, and testing conventions

- Stated in `AGENTS.md`: smallest supported outcome; no new abstraction, option,
  state, dependency or fallback without a requirement or released contract;
  Python constructibility and monkeypatched states do not establish support;
  preserve positional parameter and dataclass field order; direct replacement
  over shims for unreleased interfaces; findings need a supported trigger and a
  concrete consequence; Python comments are full sentences; examples import
  decorators from `agents.decorators`.
- Stated in `tests/README.md`: prefer `ScriptedModel`, `ScriptedRealtimeModel`,
  `agents.voice.testing`, `scripted_sandbox_session()`; wait on observable
  state not time; `serial` marker only for demonstrated interference; keep
  release compatibility unit tests under 1.5 seconds combined; snapshots via
  `inline-snapshot` and `make snapshots-fix`.
- Observed in recent merged PRs: titles mix `fix:`, `docs:`, `ci:`,
  `refactor:` prefixes with plain sentences (for example #6066, #6067, #6070,
  #6092, #6096). Not enough evidence for a single house title style.

## Technology and toolchain map

- Python `>=3.10` (`pyproject.toml`), CI runs 3.10, 3.11, 3.12, 3.13, 3.14
  (`tests.yml` matrix); `uv`; `make` targets from `Makefile`: `sync`, `format`
  (`ruff format`, `ruff check --fix`), `format-check`, `lint` (`ruff check`
  plus `check_optional_truthiness.py`), `mypy`, `pyright`, `typecheck`
  (both in parallel), `tests` (parallel then serial), `tests-review`,
  `tests-asyncio-stability`, `tests-repo-skills`, `coverage`,
  `integration-tests*`, `examples-*`, `build-docs`.
- Runtime dependencies include `openai>=3,<4`, `pydantic>=2.12.2`, `mcp`,
  `websockets`, `httpx2`; many security floors are pinned in `pyproject.toml`.
- Docs: `mkdocs.yml`, `docs/` (generated `ja`, `ko`, `zh` pages must not be
  edited), deployed by `docs.yml`.
- Not executed here: every command above.

## Check cycle

- `tests.yml` (`pull_request`, `push`, `merge_group`): jobs `lint`,
  `typecheck`, `mypy-win32`, `tests` (matrix, `make coverage` on 3.14 with a
  Playwright realtime frontend test, `make tests` on the others,
  `tests-asyncio-stability` on 3.10 and 3.14), `containers`,
  `native-macos-sandbox`, `mcp-v2-compat`, `mcp-v1-compat`,
  `packaged-contract` (3.10, 3.14, Windows), `prospective-release-contract`,
  `tests-windows` (3.10, 3.13), `build-docs`. A `detect-changes.sh` step skips
  test steps for non-code changes.
- Other workflows: `release-readiness.yml` (`Release readiness` gate on
  PRs to `main`), `repo-skills.yml`, `codeql.yml`, `docs.yml`,
  `release-please.yml`, `release-candidate.yml`, `release-readiness-refresh.yml`,
  `publish.yml`, `issues.yml` (close inactive issues).
- Automated review: a `chatgpt-codex-connector[bot]` review summary with
  `mergeGateEnabled: true` appears on #4836 (2026-09-02). Whether it is a
  required gate today was not read.
- Required contexts: unknown (branch protection not readable with this token).

## Merged PR patterns

- Of the 60 most recently updated closed PRs fetched (2026-11-16 to 2026-11-19), every
  merged PR was authored by a maintainer-side account or a bot: `markstuart-oai`
  (native harness and docs), `seratch` (SDK fixes such as #6037, #6040, #6041,
  #6046, #6047), `jbeckwith-oai`, `ashwinnathan-openai`, `dependabot[bot]`,
  `openai-sdks[bot]` (release PR #5394). The API labels the `-oai` accounts
  `CONTRIBUTOR`, so association alone does not identify collaborators.
- Fixes are narrow and named for the exact behavior (#6040, "report completed
  output guardrails when a tripwire fires"; #6046, "preserve usage from failed
  and incomplete Responses calls").
- No merged PR by an outside account appeared in the sample.

## Closed-unmerged PR patterns

- Outside PRs: #4948 (`MohammedAlkindi`, sandbox archive symlink check) closed
  after a maintainer comment 2026-09-10 saying the helper's only runtime caller
  is UnixLocal hydration, which rejects Windows, and recommending closure.
  #4954 (`subhashpolisetti`, docs clarification) closed 2026-09-28 after
  `jbeckwith-oai` carried it forward in #5223, crediting the author.
  #4836 (`systemsailab`, third-party example) closed 2026-10-01 because the SDK
  already supports the integration through `Agent.tools` and the example added
  only vendor-specific usage. #3758 (`hedging8563`, model provider example)
  closed 2026-07-08; closure reason not read.
- Maintainer-account PRs closed the same day (#6086, #6084, #6082, #6080,
  #6083, #6085, #6078, #6022, #6031) look like superseded or abandoned
  branches; closure reasons were not read: unknown.
- Takeaway: wrong-scope or low-value outside PRs close with a stated scope
  reason; narrow genuine fixes can be re-authored by maintainers.

## Rules for the project skill

- Do not open a PR: the user is not a collaborator (`push: false`).
- Use issues for outside input, with version, expected and actual behavior
  and a small sanitized reproduction; never file one without authorization.
- Report vulnerabilities only through `SECURITY.md`'s private channel.
- If access changes, read `AGENTS.md` and the matching `.agents/references/`
  file before editing; run the final stack only in an isolated checkout.
- Keep fixes to the smallest supported outcome and do not add abstractions.

## Unknowns and refresh triggers

- Required status contexts and rulesets on `main`; recheck with a token that
  can read them before reporting RFM.
- Whether the Codex review is a merge gate today.
- Whether any outside PR has been merged since `cc1493686`; the sample covers
  60 PRs and found none.
- Closure reasons of #3758 and the maintainer-account PRs listed above.
- Live DCO, CLA or signing rule: none found; recheck before any publication.
- Whether upstream commands run on this host (`uv`, Python 3.14, package index
  access).
- Refresh when `CONTRIBUTING.md`, `AGENTS.md`, `tests.yml`, `CODEOWNERS` or the
  user's repository permission changes.
