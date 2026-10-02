# NeMo Fabric bootstrap report

Snapshot: 2026-10-02, main `3c437fd20a063aa73723f24842142b27e1effa8d`.
Canonical repository: https://github.com/NVIDIA/NeMo-Fabric
Public, active, Apache-2.0. Evidence was read through authenticated `gh`.

## Observed contribution contract

[CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/CONTRIBUTING.md) restricts PR creation to approved developers. External
contributors provide issues or patch descriptions for maintainer adoption.
[.github/CODEOWNERS](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/CODEOWNERS) assigns general, documentation, dependency and
access-policy approver groups. DCO sign-off and at least one approval are required;
CI must pass. No numeric per-author cap was found in inspected policy.
[AGENTS.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/AGENTS.md) requires maintainer-skill routing, conventional titles,
work-based branch names and synchronized public docs. Review updates must not
force-push. [SECURITY.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/SECURITY.md) requires private vulnerability reporting.
The live [.github/pull_request_template.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/pull_request_template.md) has three main headings and
two confirmation boxes; [.agents/skills/prepare-pr/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.agents/skills/prepare-pr/SKILL.md) additionally
requires Details and Validation. Preserve both requirements.

## GitHub access path

`gh auth status`, repository metadata, contents, tree, issue list and PR reads
succeeded. No connector was used. No access denial occurred. Developer group
membership, branch protection and push transport remain unverified. No login,
credential setup, write probe, external write, branch, worktree or commit was made.
Only selected NeMo-Fabric files were downloaded into workspace TMPDIR. No other
repository was read, including linked dependencies and reusable workflow sources.

## Architecture and ownership map

[README.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/README.md) describes a consumer-facing interface for normalized harness
execution. [crates/fabric-core/src/lib.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/crates/fabric-core/src/lib.rs) exports configuration, discovery,
plans, diagnostics and execution contracts. [crates/fabric-core/src/runtime.rs](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/crates/fabric-core/src/runtime.rs)
implements process/lifecycle helpers and normalized request/result handling.
The Python [sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime.py](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/sdk/python/nemo-fabric-runtime/src/nemo_fabric/runtime.py)
owns stateful Runtime orchestration, serial invocation and cleanup, with invocation
overrides taking precedence over runtime overrides. The Rust CLI and PyO3 bridge
are separate crates declared in [Cargo.toml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/Cargo.toml).

Adapters translate normalized inputs to harness behavior. Descriptor files provide
capability/discovery data; language bindings and schemas are public compatibility
boundaries. Generated declarations and API references must remain synchronized.
Inference: contract changes have a larger cross-language validation boundary than
an isolated adapter change. This follows the source layout and explicit test policy,
not a claim that all internal call paths were exhaustively traced.

## Design, coding, and testing conventions

[CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/CONTRIBUTING.md) prescribes typed Python public APIs, strict TypeScript,
preserved wire names, generated declarations and SPDX source headers.
[.agents/skills/validate-change/SKILL.md](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.agents/skills/validate-change/SKILL.md) owns the affected-surface test
matrix. Its Harbor example names an older test path; the current tree places the
runner test at `tests/integrations/test_harbor_runner.py`. Verify paths before use.
Do not copy stale paths or treat a documentation example as executed proof.

## Technology and toolchain map

[Cargo.toml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/Cargo.toml): three Rust crates, edition 2024, PyO3 bridge.
[pyproject.toml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/pyproject.toml): uv workspace and development/test dependencies.
[justfile](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/justfile): build, language tests, packaging and docs recipes.
Contributor prerequisites: stable Rust, Python >=3.11, Node >=20.18.3, uv,
just >=1.50.0. Source setup includes a Hermes checkout outside this task's scope;
that recipe was not run. The adapter lists proportional validation commands.

Observed workflows: [.github/workflows/ci_check.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/ci_check.yml) (Pre-commit),
[.github/workflows/ci_rust.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/ci_rust.yml), [.github/workflows/ci_python.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/ci_python.yml)
(including adapter E2E), [.github/workflows/ci_typescript.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/ci_typescript.yml) (contract
Node 20.18.3/24, adapters 22.19.0/24 and Bun 1.4.2).
[.github/workflows/request-nvskills-ci.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/request-nvskills-ci.yml) calls an external reusable
workflow; its contents were not fetched because they belong to another repository.
[.github/workflows/do-not-merge.yml](https://github.com/NVIDIA/NeMo-Fabric/blob/3c437fd20a063aa73723f24842142b27e1effa8d/.github/workflows/do-not-merge.yml) fails while the merge-hold label applies.
Required branch-protection status names are unknown, not inferred from workflows.

## Merged PR patterns

Bounded recent sample, all merged October 1 or 2, 2026; bodies, files, reviews and
comments inspected. Validation below is author-reported, not rerun in bootstrap.

- [#355](https://github.com/NVIDIA/NeMo-Fabric/pull/355): a narrow TypeScript audit
  exception with regression tests, attribution update, test evidence and a removal
  issue (#354). Specialized approval preceded the merge.
- [#348](https://github.com/NVIDIA/NeMo-Fabric/pull/348): adapter-local compatibility
  shim plus focused tests. Body distinguishes passing targeted tests from an
  unrelated environment failure and unfinished attribution checks. Human review
  and approval occurred the same day; this is an observation, not a review SLA.
- [#342](https://github.com/NVIDIA/NeMo-Fabric/pull/342): coordinated lockfile-only
  updates and regenerated attribution; reported lock checks and explicitly omitted
  runtime tests. Two approving reviews. Do not infer a general test waiver.

Recurring useful pattern: describe concrete scope and reviewer entrypoint, keep
license evidence with dependency edits, and distinguish passed from omitted tests.
Release-branch PRs in this sample do not change the default contribution base.

## Closed-unmerged PR patterns

- [#344](https://github.com/NVIDIA/NeMo-Fabric/pull/344): closing comment explicitly
  says main/0.4 already contains the fix via #313 and the consumer will upgrade
  instead of taking a 0.3 patch. Classification: superseded backport, not poor code.
- [#331](https://github.com/NVIDIA/NeMo-Fabric/pull/331): stacked telemetry work;
  no explicit closure explanation found in inspected body/comments/reviews.
- [#330](https://github.com/NVIDIA/NeMo-Fabric/pull/330): stacked Remote Agent
  configuration work; closure reason unknown from inspected evidence.

## Current overlap

Open PR snapshot includes #359 (OpenClaw skill paths), #358 (Relay session root),
#357 (Harbor 0.23/Pi/Codex), #345 (Cline example), and #340 (hero diagram).
Open issues include #354 and #347 (temporary compatibility removal), #316 (ACP),
#298 (health checks), #297 (Pi resume), and #267 (resource statistics).
These are reconnaissance, not eligible/unclaimed candidates. No issue selection
or exhaustive body/comment overlap screening was performed because bootstrap
starts no contribution. Re-read live state before any future selection.

## Rules for the project skill

Verify approved-developer access before PR publication; keep generated contract
surfaces in parity; select tests by affected language; preserve template and DCO;
check existing main/release fixes before backports; separate human approvals,
NVSkills checks and actual hosted validation. Use upstream skills for detailed work.

## Environment proof and delivery limits

This bootstrap changes only Pulsar Markdown guidance and registry data. Upstream
build/test commands were source-verified, not executed: a full source checkout,
native builds and harness dependencies were not prepared, and Hermes setup would
retrieve an excluded repository. Contribution readiness is therefore provisional.
Local adapter structure, discovery and link validation are recorded in the task
receipt. Publication, comments, reviews, pushes, merges and schedules were neither
authorized nor attempted; any publication-dependent work is blocked by run scope.

## Unknowns and refresh triggers

Refresh on upstream policy, default branch, CI, public-contract or release-workflow
changes and before contribution. Verify developer membership with an authorized
maintainer when publication is requested. Recheck numeric caps, required checks,
CLA/signature requirements beyond documented DCO, and real local environment proof.
