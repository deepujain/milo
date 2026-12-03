# NeMo Relay bootstrap report

Snapshot: 2026-10-27 America/Los_Angeles, main `7018fefc1b3d4ea4274cb9fbcf913b4e78241123`.
Canonical repository: https://github.com/NVIDIA/NeMo-Relay
Host: GitHub. Public, active, default branch `main`, Apache-2.0, workspace 0.11.0.
Evidence collection finished: 2026-10-28T01:28:12.444865+00:00.

## Observed contribution contract

- [AGENTS.md](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/AGENTS.md) requires scoped edits, source-owned generated
  outputs, affected-surface validation and explicit user approval for external
  issue/PR actions. This run permits local bootstrap only.
- [CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/CONTRIBUTING.md) requires issue discussion before
  bug-fix PRs and maintainer-reviewed design approval before feature PRs. External
  contributors use GitHub issues; NVIDIA contributors may use GitHub or Linear.
  No internal tracker was accessed. Do not open premature drafts.
- The same guide limits contributors outside the development team to **three open
  PRs including drafts**, requires DCO on every PR commit, current-main rebasing
  before submission, additional commits rather than force-pushes during review,
  at least one approving review, and passing CI. No general cryptographic signing
  requirement was established; do not confuse DCO with verified signatures.
- The [PR template](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/pull_request_template.md) includes Overview,
  ownership/license and duplicate-search confirmations, Details, reviewer starting
  point and Related Issues. CONTRIBUTING additionally asks what/why/how, testing
  and breaking changes. Preserve the current template rather than a generic body.
- [CODEOWNERS](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/CODEOWNERS) assigns default developer ownership,
  administrator ownership for CODEOWNERS, dependency approvers for attribution,
  and documentation reviewers for docs/Fern. Publicly visible team names do not
  establish {{you.name}}'s membership or a cap exemption.
- [SECURITY.md](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/SECURITY.md) routes vulnerabilities to NVIDIA PSIRT,
  not public GitHub. The [code of conduct](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/CODE_OF_CONDUCT.md)
  is part of the contributor surface. Issue templates distinguish bugs,
  enhancements, documentation, epics and initiatives.
- Commit identity for authorized future work is {{you.name}}
  <{{you.email}}>; login/fork owner `{{you.github}}`. No commit, sign-off or
  fork remote was created in this bootstrap.

## GitHub access and local preparation

Authenticated `gh auth status`, `gh repo view`, commit/tree/archive API reads,
PR list/view/comment reads and issue listing succeeded. Effective repository
permission was **READ**. No GitHub connector was used. A `gh api` archive at the
recorded SHA was extracted as regular files into a new TMPDIR directory; no
existing target checkout was modified or assumed to exist.

User authorization forbids writes, so fork creation, push transport, signing,
CI dispatch, publication and review submission were not probed. No login,
credential helper or global configuration was changed. Read access does not
prove write access, runner-vetting rights or development-team membership.

## Architecture and ownership map

Observed, from [architecture](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/docs/about-nemo-relay/architecture.mdx),
[runtime exports](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/crates/core/src/lib.rs) and
[workspace members](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/Cargo.toml):

| Owner | Runtime role and dependency direction |
| --- | --- |
| `crates/core` | Rust runtime: scopes/context, ordered registries, managed calls, codecs, plugins and queued observability |
| `crates/types`, `crates/plugin` | Shared API/codec/plugin contracts and plugin SDK; consumers use these instead of duplicating wire/runtime contracts |
| `crates/adaptive`, `crates/pii-redaction` | Plugin components using the shared lifecycle |
| `crates/cli` | CLI hosts runtime and owns daemon, gateway, sessions, hooks, installation and diagnostics |
| `crates/python`, `python/nemo_relay` | PyO3 bridge plus Python API wrappers and framework integrations |
| `crates/node` | N-API bridge, JavaScript/TypeScript-facing package |
| `crates/ffi`, `go/nemo_relay` | Experimental C ABI and source-first Go/CGo binding |
| `crates/worker-proto`, `crates/worker`, `python/plugin` | gRPC contracts, out-of-process workers and Python worker support |
| `docs`, `fern`, package tests and examples | User contracts, generated API reference presentation, focused behavior proof |

Runtime hosts/integrations call bindings or Rust core. Active scope state defines
ownership, parentage and visible registrations. Core resolves guards/intercepts,
executes calls and emits event snapshots; the async dispatcher delivers these to
subscribers/exporters. Awaited middleware and queued subscriber work have different
completion semantics. `flush_subscribers` is the explicit delivery barrier; preserve
exporter deregister/flush/shutdown ordering. The
[shared-runtime guard](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/crates/core/src/shared_runtime.rs) prevents
incompatible binding owners from silently creating separate runtimes in one process.

[Configuration guidance](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/docs/getting-started/configuration.mdx)
separates API registrations from plugin objects/TOML and operational logging.
Scope-local registrations are cleaned with their owner; global registrations need
deregistration. ATOF/ATIF files and OTLP are event outputs, not the execution
context stack. The CLI's configuration and session modules own its host state.

Generated artifacts belong to their tools: [FFI build.rs](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/crates/ffi/build.rs)
uses cbindgen; the justfile owns Python worker protobuf generation/checking and
Node builds; docs recipes regenerate API references. Do not edit those outputs
by hand. This is a source-observed map; no runtime tracing was performed.

## Design, coding, and testing conventions

AGENTS owns ordinary validation and naming. Load at most the directly applicable
specialized maintainer skill, according to
[maintainer skill boundary](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.agents/skills/README.md). Consumer usage
skills under `skills/` have a separate audience. Preserve tokio/callback/future
lifetimes, scope ownership and binding JSON/error conventions. Check only the
bindings whose observable contracts can change. Update affected public docs and
examples. Preserve SPDX headers and SKILL YAML frontmatter.

Accepted examples reinforce lifecycle tests and ownership rather than arbitrary
style: #1546 exercises scheduler/thread boundaries; #1547 uses owning Agent scope
identity with a session fallback; #1548 tests typed tool results, replay and
malformed/special values. Those examples support focused proof, not a mandate to
run every language suite for every Rust or prose edit.

## Technology and toolchain map

| Surface | Evidence and constraints |
| --- | --- |
| Rust | [toolchain](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/rust-toolchain.toml) pins 1.96.1; Cargo workspace edition 2024, version 0.11.0, shared lockfile |
| Python | [pyproject](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/pyproject.toml) requires >=3.11, uv workspaces, maturin >=1.12.6,<2.0, Ruff/ty |
| Node.js | [root package](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/package.json) requires >=24.13.1, npm 11.19.0 workspace and TypeScript; native package is `nemo-relay-node` |
| Go | [go.mod](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/go/nemo_relay/go.mod) requires 1.24, stricter than CONTRIBUTING's >=1.21 |
| CI tools | [version pins](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/ci-tool-versions.env) sets Rust 1.96.1, Go 1.27.1, Node 24.21.0, uv 0.13.4, just 1.47.1, nextest 0.9.133 and cargo-about 0.9.1 |
| Commands | [justfile](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/justfile) owns builds, tests, docs, generation and package workflows |
| Hooks | [pre-commit config](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.pre-commit-config.yaml) owns formatting, lint/type checks, link/header/lockfile checks and dependency audits |

Start with a focused native test, then `just test-rust`, `just test-python`,
`just test-node` or `just test-go` for directly affected surfaces. Rust's recipe
uses cargo-nextest with locked workspace tests excluding Python/Node crates and
isolates runtime configuration. Python's canonical recipe excludes framework
integrations; use the separate `test-python-langchain` and
`test-python-google-adk` recipes for those changes. Python plugin lanes are also
separate. Go's recipe builds release FFI. Do not confuse one suite with all
integration coverage. Packaging/generation changes may need build-only proof.

Use staged `uv run pre-commit run`; `--all-files` is reserved for explicit requests,
release preparation and reproducing CI. Source setup documents `uv sync` and
language build recipes. `just docs` depends on example checks, regenerates API
references, and runs Fern validation/link checks. These commands are read from
source and have **not** been run during bootstrap.

[CI entrypoint](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/workflows/ci.yaml) calls Changes, Check,
License Diff, Rust, Go, Node.js and Python workflows with path/condition filtering.
[path filters](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/ci-path-filters.yml) determine applicability;
packaging/smoke and docs checks are conditional. Fork-local workflows skip jobs;
fork PRs targeting upstream are eligible. Current required branch-protection
contexts were not established.

[Request NVSkills CI](https://github.com/NVIDIA/NeMo-Relay/blob/7018fefc1b3d4ea4274cb9fbcf913b4e78241123/.github/workflows/request-nvskills-ci.yml)
delegates to a pinned NVIDIA/skills workflow. Its external implementation is
outside this repository-only bootstrap. Recent PRs show CI Pipeline, CodeRabbit,
DCO, NVIDIA request/validation and Fern checks. Runner validation can require
human authority; no dispatch, approval, rerun or automated reply was attempted.

## Merged PR patterns

The recent list sample covered 12 merged PRs. Bodies/files/reviews/check names
were inspected in detail for these four:

- [#1548](https://github.com/NVIDIA/NeMo-Relay/pull/1548), merged 2026-10-27:
  Python tool-result typing, related serialization helpers, integration regression
  tests and contract docs together. Reviewer starting points identify the owning
  codec/tests. Approvals and CodeRabbit review are visible.
- [#1547](https://github.com/NVIDIA/NeMo-Relay/pull/1547), merged 2026-10-27:
  CLI turn identity fix, lifecycle tests and telemetry docs. Human review requests
  owning Agent scope as primary identity with session fallback; the final body
  describes that ownership. Follow-ups and approvals demonstrate review iteration.
- [#1546](https://github.com/NVIDIA/NeMo-Relay/pull/1546), merged 2026-10-27:
  Go scope thread affinity, nested/failure behavior and scheduler-boundary tests.
  This supports proving callback/thread lifetime behavior in the affected binding.
- [#1539](https://github.com/NVIDIA/NeMo-Relay/pull/1539), merged 2026-10-26:
  CONTRIBUTING-only etiquette clarification, approved with proportional prose/hook
  validation reported in its body and no unnecessary language suites.

The template confirmations, Details and reviewer starting point recur. Tests and
docs follow affected behavior. PR bodies are historical validation claims; their
commands were not rerun here. Observed rapid merges do not promise a review SLA.

## Closed-unmerged PR patterns

The list sample covered eight closed-unmerged PRs. Detailed evidence includes:

- [#1515](https://github.com/NVIDIA/NeMo-Relay/pull/1515): the
  [closure comment](https://github.com/NVIDIA/NeMo-Relay/pull/1515#issuecomment-6404316304)
  explicitly says "Closed due to submitter having too many open PRs". Its earlier
  runner-validation notice is a separate execution gate, not the stated closure
  reason. Enforce the current cap, including drafts.
- [#1426](https://github.com/NVIDIA/NeMo-Relay/pull/1426): the
  [author comment](https://github.com/NVIDIA/NeMo-Relay/pull/1426#issuecomment-6302451470)
  says "Opened from wrong branch". Check branch identity instead of interpreting
  this as rejection of the pricing fix.
- [#1532](https://github.com/NVIDIA/NeMo-Relay/pull/1532),
  [#1533](https://github.com/NVIDIA/NeMo-Relay/pull/1533), and
  [#1534](https://github.com/NVIDIA/NeMo-Relay/pull/1534): guide drafts with declared
  parent dependencies. Inspected bodies/comments/reviews give no explicit closure
  reason or confirmed replacement. Classification: **unknown**, not bad design.
  CodeRabbit notices show draft auto-review can be skipped; that is no clearance.

## Current overlap and queue

At the evidence snapshot, the full open-PR listing returned three PRs: quick-start
E2E CI [#1485](https://github.com/NVIDIA/NeMo-Relay/pull/1485), OpenClaw quick-start
[#1331](https://github.com/NVIDIA/NeMo-Relay/pull/1331), and endpoint session filters
[#1009](https://github.com/NVIDIA/NeMo-Relay/pull/1009). None was authored by
`{{you.github}}`. The open-issue listing returned zero items. These observations can
change and are not a candidate-availability claim. No issue was selected; deep
candidate-body/comment/link/search screening is deferred until authorized Launch.

The new registry row uses `untracked` and **Dashboard visible**, keeping the card
available with contributions paused. The bootstrap request selects no numeric
queue target. Do not activate the scaffold's default five, exceed the applicable
upstream three-PR cap, or infer development-team membership.

## Rules for the project skill

1. Preserve explicit issue/design gates and conservative applicable cap accounting.
2. Keep execution, event sanitization and asynchronous subscriber delivery distinct.
3. Put lifetime fixes in the owning runtime/binding and test the changed boundary.
4. Use manifest versions where broad contributor text lags them; refresh conflicts.
5. Use actual affected-suite and CI conditionals; skipped forks/drafts are no proof.
6. Follow direct closure evidence; inspect actual branch and replacement state.
7. Keep this bootstrap visible and paused; every external write remains blocked.

## Environment proof, unknowns and refresh triggers

The host has uv, Node and npm, but **no just, Cargo or Go** executable. `just --list`
and upstream build/test/docs recipes therefore were not run. No toolchain or
dependency installation was attempted. This is guidance preparation with explicit
environment limits, not a verified NeMo Relay runtime or contribution-ready claim.

Starfighter-specific proof will exercise the real discovery function, verify the single
adapter/row and paused visibility, resolve links against the archive, validate
skill layout and review the complete local profile. Results are retained in
`references/bootstrap-task.md` and `references/bootstrap-quality.json`.

Refresh after changes to main/version, AGENTS/CONTRIBUTING/CODEOWNERS, the PR
or issue templates, tool pins/manifests, CI filters/delegated checks, binding or
plugin contracts, or recurring review outcomes. Before contribution, recheck
team membership/cap, current overlap, required checks, runner authority, signing
requirements beyond DCO and Git transport. Those are unverified boundaries.

Publication-dependent work is **blocked by this run's local-only authorization**.
The user must separately authorize contribution resumption and external writes;
maintainer discussion/design gates and any runner/protection requirements still
apply. No push, PR, comment, review, CI mutation, merge, auto-merge, schedule,
branch, worktree or commit was created. No other checkout was modified.
