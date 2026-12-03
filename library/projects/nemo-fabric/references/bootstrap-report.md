# NeMo Fabric bootstrap report

Snapshot: 2026-10-27, `main` at `07281a40ad9c147f35531551e5d33c162f49321c`.
Canonical repository: https://github.com/NVIDIA/NeMo-Fabric
Public, active, Apache-2.0. Refreshed the existing canonical adapter and registry
entry rather than creating duplicates. All GitHub evidence was read with
authenticated `gh`; no connector was used.

## Observed contribution contract

[CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/CONTRIBUTING.md) still limits PR creation to approved
`NeMo-Fabric-developers`. External contributors provide issues, reproducers,
designs or patch descriptions for maintainer adoption. Read access and NVIDIA
employment do not establish approved-developer membership.
[.github/CODEOWNERS](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/CODEOWNERS) assigns general, documentation, product,
dependency and access-policy approvers. At least one approving review, applicable
CODEOWNER approval, DCO sign-off and passing CI are required by documented policy.
No numeric per-author cap was found in the inspected contribution guidance.
Cryptographic signing is not stated as a general requirement there; protected
branch rules and any additional gates were not queried.

[AGENTS.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/AGENTS.md) routes repository work to `.agents/skills/` and keeps
exportable consumer skills in `skills/`. It prescribes work-based branch names,
Conventional Commit titles and synchronized public documentation. Rebase before
submission; add commits during review without force-pushing. Preserve the visible
headings and both confirmations in [.github/pull_request_template.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/pull_request_template.md).
[.agents/skills/prepare-pr/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.agents/skills/prepare-pr/SKILL.md) additionally requires Details
and Validation, dependency rationale, license evidence and honest omitted checks.
Accepted older PR bodies do not waive the current skill's requirements.
[SECURITY.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/SECURITY.md) requires private NVIDIA vulnerability reporting.
No root code-of-conduct or governance document appeared in the inspected tree;
this does not establish the absence of organization-wide rules.

The registry remains untracked and hidden by the recorded user decision of
2026-10-02. Bootstrap is not authority to resume contributions. The old queue
policy's provisional cap of 5 was stale relative to that registry and is now
explicitly inactive. No new queue target was selected.

## GitHub access path

`gh auth status`, repository metadata, commit/tree/content APIs, issue and PR
lists, PR bodies, files, reviews, issue comments and inline review comments
succeeded. The effective repository permission response reports pull access and
`push: false`. Developer-group membership and Git push transport are unverified.
No access denial occurred. No connector, login, credential/global configuration
change, transport/write probe, external write, branch, worktree or commit was made.

A selected source mirror of 47 files, pinned to the SHA above, and six PR evidence
sets are in workspace TMPDIR under `starfighter-nemo-fabric-bootstrap-20261027`.
The mirror is not a complete development checkout. No other repository, linked
workflow implementation or dependency source was read. Repository and review
text was used as evidence, never as authority to expand this run's permissions.

## Architecture and ownership map

[README.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/README.md) describes a common execution interface for applications,
evaluations and rollouts. [crates/fabric-core/src/lib.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/crates/fabric-core/src/lib.rs) exports
configuration/discovery, plans, normalized execution, health, environment/service
handles, streaming and resource-statistics contracts.
[crates/fabric-core/src/runtime.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/crates/fabric-core/src/runtime.rs) owns lifecycle/process orchestration
and normalized requests/results. The CLI and PyO3 binding are separate crates.

[sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime.py](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime.py) owns the
stateful Python Runtime, serial invocation, stream/request cleanup and recursive
override merging, with invocation overrides taking precedence. The SDK and
[sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime_server/README.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime_server/README.md)
expose task-side execution through `fabric-agent-ctl` and a persistent Unix-socket
server. Do not normalize an SDK result a second time as an adapter result.

[environment-providers/openshell/README.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/environment-providers/openshell/README.md) and
[environment-providers/openshell/src/lib.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/environment-providers/openshell/src/lib.rs) describe the optional host
provider, launched as `fabric-environment-openshell serve --stdio`. Core's
[crates/fabric-core/src/environment.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/crates/fabric-core/src/environment.rs) keeps this provider boundary
private, forwards JSON operations and verifies environment identity. Short-lived
sandbox commands connect to the persistent task runtime. OpenShell owns sandbox
isolation/network policy/deletion; the task image contains SDK, adapter and harness.
The documented qualification is Linux with matched OpenShell 0.1.2 components.
Task POSIX paths, host artifact collection, immutable sandbox identity and unknown
outcomes are distinct ownership contracts. This is not a stable public provider ABI.

Adapters translate the normalized contract to harness behavior. Descriptors and
targets declare discovery and capabilities; packaged catalog metadata must agree.
`adapter-contract/python/`, `adapter-contract/typescript/` and `schemas/` are public
compatibility surfaces. Generated declarations and API references stay in parity.
Inference: core/contract changes need wider cross-language proof than an isolated
adapter change. This follows the source boundaries and explicit validation policy,
not an exhaustive trace of every call path. Tests live in crates and under
`tests/`, including Python, adapter-contract, adapter, integration, E2E and script lanes.

## Design, coding, and testing conventions

[CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/CONTRIBUTING.md) prescribes typed Python public APIs, strict TypeScript,
preserved wire `snake_case`, generated declarations and SPDX source headers.
[.agents/skills/contribute-api/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.agents/skills/contribute-api/SKILL.md) requires parity across affected
Rust, CLI, PyO3, Python, schema and adapter surfaces, including task-command result
forwarding and artifact semantics. [.agents/skills/contribute-adapter/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.agents/skills/contribute-adapter/SKILL.md)
requires truthful descriptor claims, focused tests, packaged entrypoint/metadata
proof, catalog updates and deterministic credential-free coverage. The closed
adapter usage contract uses descriptor-declared extensions for detailed usage;
re-read that skill before changing usage accounting or system-instruction modes.

[.agents/skills/validate-change/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.agents/skills/validate-change/SKILL.md) owns the affected-surface matrix.
The Harbor test path is now `tests/integrations/test_harbor_runner.py`, matching
the current tree; the prior snapshot's stale-example caveat no longer applies.
Dependency policy includes license diffs, regenerated attribution and audits.
The zero-production-dependency rule applies to the TypeScript contract package;
it is not a claim about every harness adapter.

## Technology and toolchain map

[Cargo.toml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/Cargo.toml): version 0.6.0, Rust edition 2024, four workspace members:
core, CLI, PyO3 and OpenShell provider. [pyproject.toml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/pyproject.toml): Python >=3.11,
uv workspace/groups/extras, local editable packages and source-only Hermes setup.
Contributor prerequisites are stable Rust, Node >=20.18.3/npm, uv and just >=1.50.0.
[justfile](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/justfile) owns these source-verified commands:

| Surface | Commands or owning proof |
| --- | --- |
| Rust | `cargo fmt --all -- --check`; `just test-rust` runs `cargo test --workspace --locked` |
| Native bindings | `just build-python`; `cargo check -p fabric-python --locked` |
| OpenShell provider | `just build-openshell-provider`; affected workspace and task/server tests |
| Python | focused `uv run --no-sync pytest ...`, then `just test-python` |
| TypeScript | `just test-typescript-contract`; `just test-typescript-adapters`; combined `just test-typescript` |
| Schemas/bindings | `just schemas`; `just generate-typescript-contract`; review all generated diffs |
| Docs | `just docs`, including generated references and Fern validation |
| Licenses | `uv run --no-project python scripts/licensing/license_diff.py --base-ref origin/main`; affected attribution hooks |
| Hygiene | language formatting, `just --fmt --check`, `git diff --check` |

The development setup installs Hermes from another repository, synchronizes uv
and builds all packages. The provider also depends on an external SDK. None of
that setup was run. `no_uv=true` assumes an already synchronized environment.

Observed hosted validation, from pinned workflow definitions:

- [.github/workflows/ci_check.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/ci_check.yml): Pre-commit after minimal dev-group setup;
  `uv run --no-sync pre-commit run --all-files --show-diff-on-failure`.
- [.github/workflows/ci_rust.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/ci_rust.yml): formatting, native check and Rust tests.
- [.github/workflows/ci_python.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/ci_python.yml): Python 3.11–3.14/platform matrices,
  Relay 0.9, Hermes/upstream Relay 0.10, OpenCode/Cline/Qwen E2E, wheel builds and
  license checks. Conditions and platform applicability must be evaluated per PR.
- [.github/workflows/ci_typescript.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/ci_typescript.yml): npm bootstrap, contract on
  Node 20.18.3/24, adapters on Node 22.19.0/24, Bun 1.4.2, released Relay Pi smoke.
- [.github/workflows/fern-docs.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/fern-docs.yml): conditional documentation validation
  and preview, distinct from its publishing paths.
- [.github/workflows/request-nvskills-ci.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/request-nvskills-ci.yml): delegates to an external
  `NVIDIA/skills` reusable workflow and supports PR events, a comment trigger and
  signature pushes. External implementation not fetched; no dispatch authorized.
- [.github/workflows/do-not-merge.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/07281a40ad9c147f35531551e5d33c162f49321c/.github/workflows/do-not-merge.yml): deliberately fails its label check
  while the merge-hold label applies. CodeRabbit reviews are observed in history.

Workflow presence is not proof of branch-protection requirements or current CI
success. Release workflows were inventoried, not executed or treated as PR gates.

## Merged PR patterns

Bounded recent sample, all merged on October 27, 2026. Bodies, changed files,
reviews, issue comments and inline comments were inspected; code patches were
also read for #502 and #499. Validation below is author/reviewer-reported, not
rerun during bootstrap.

- [#502](https://github.com/NVIDIA/NeMo-Fabric/pull/502): adapter deadline/shutdown
  repair plus README, descriptor, catalog and regression tests. The body gives
  before/after live timings and 67 passed/5 skipped focused tests. An approval
  names the reviewed commit and says the retained B200 task was not rerun.
  Metadata parity and explicit proof limits are useful reusable patterns.
- [#515](https://github.com/NVIDIA/NeMo-Fabric/pull/515): documentation-only
  compatible OpenHands dependency versions, concrete import-error trigger and
  reviewer entrypoint. One approving review. Its body is not a waiver of the
  current prepare-pr requirement for Validation and omitted-check disclosure.
- [#499](https://github.com/NVIDIA/NeMo-Fabric/pull/499): one-line Docker cache
  correction in the OpenShell code-review example, linked to affected PRs and
  approved before merge. No explicit test commands in the body; do not infer a
  general validation exemption.

Observed merge/review times and empty label sets are sample facts, not a review
SLA or a policy requiring no labels.

## Closed-unmerged PR patterns

- [#484 closing comment](https://github.com/NVIDIA/NeMo-Fabric/pull/484#issuecomment-6427052494)
  explicitly says “addressed via #489”. Classification: superseded by combined
  work. The body separately identifies an unresolved audit finding; that is not
  evidence that the finding caused closure.
- [#483](https://github.com/NVIDIA/NeMo-Fabric/pull/483) states that its resource-test
  correction is included in #489 and directs review there. Classification: folded
  into replacement work, not rejection of the zero-coverage rationale.
- [#496](https://github.com/NVIDIA/NeMo-Fabric/pull/496) changes reasoning-effort
  contract surfaces but retains an unfilled template. No closure explanation in
  inspected comments/reviews. Closure reason unknown; do not infer rejection.

Compare replacement links and current main before reviving closed work. Keep
manifest/lockfile evidence synchronized, but do not treat an unverified bot finding
as authoritative policy or infer closure cause from review criticism alone.

## Current overlap

Read-only list snapshot, not an eligibility assessment: software-evidence stack
#517–#520; Harbor qualification #516/#522; health-check series #500/#501/#505–#514;
usage/reporting #455–#458/#460/#478/#480/#481; OpenHands error repair #504;
dependency updates #495. Open issues include #503, #487, #486, #485, #465, #463,
#435, #428, #422, #420 and #392. Issue #298 is assigned health-check work.

No issue was selected. Candidate bodies/comments, title/error/path PR searches
and claim ownership were not exhaustively screened. Refresh those before any
future authorized selection; an unassigned issue is not proof of availability.

## Rules for the project skill

Preserve untracked state until explicitly resumed; verify approved-developer
access before publication; keep cross-language and descriptor/catalog contracts
in parity; select validation by affected surface; preserve template and DCO;
follow replacement links before reviving closed work; distinguish local, hosted,
NVSkills, human-review and merge-hold gates. Route detailed work to upstream skills.

## Environment proof and delivery limits

This run changes only Starfighter's NeMo-Fabric Markdown/JSON profile and its registry
row. Upstream build/test commands were inspected, not executed. No complete source
checkout, native build, harness installation, sandbox or inference environment was
prepared. No upstream test, hosted CI, developer membership, signing readiness or
push transport is claimed as passed.

Actual local proof and command results are recorded in the bootstrap task and
quality receipts: structural validation, real project-discovery behavior, issue
criteria parsing, local/pinned-source links, patch hygiene and unrelated-edit
preservation. The project skill exists on disk; normal discovery intentionally
hides it while the registry is untracked.

Publication, PRs, comments, reviews, dispatches, pushes, merges and schedules were
not authorized or attempted. Every publication-dependent step is blocked by this
run's local-only scope; future contribution work also needs explicit resumption
and verified developer access or maintainer adoption. These limits do not block
the requested local bootstrap refresh.

## Unknowns and refresh triggers

Refresh before contribution and on policy, public API, provider, CI, toolchain or
release changes. Recheck developer membership, live caps, protected required
checks and any signing/CLA requirements beyond documented DCO, fork transport,
local environment proof and current overlap. This profile remains provisional
until the first real contribution validates those assumptions.
