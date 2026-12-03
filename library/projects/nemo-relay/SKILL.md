---
name: nemo-relay
description: Evidence-backed guidance for NVIDIA NeMo Relay, including scope and middleware ownership, language bindings, maintainer discussion, DCO, validation, and the three-open-PR external contributor cap.
---

# NVIDIA NeMo Relay Contribution Skill

Canonical repository: https://github.com/NVIDIA/NeMo-Relay

Snapshot: 2026-10-27 America/Los_Angeles, `main` at
`7018fefc1b3d4ea4274cb9fbcf913b4e78241123` (workspace version 0.11.0).
This adapter is analyzed but provisional until a real contribution verifies the
upstream environment. The project is **dashboard visible, contributions active**
(user decision 2026-11-19): Repair, Launch and Train are authorized within the
[queue policy](references/queue-policy.md).

Follow the shared [command contract](../../references/commands.md),
[contribution protocol](../../references/contribution-quality.md), and
[readiness output contract](../../references/sweep-output-contract.md).
Read the [queue policy](references/queue-policy.md) before contribution work and
use the [learning log](references/learning-log.md) for source-linked outcomes.
Read the [bootstrap report](references/bootstrap-report.md) when refreshing facts
or needing their primary source evidence.

## Contribution and access gates

- Refresh upstream `AGENTS.md`, `CONTRIBUTING.md`, `.github/CODEOWNERS`, the PR
  template, and relevant CI before work. Load at most the directly applicable
  maintainer skill from `.agents/skills/`; top-level `skills/` serves consumers.
- Features require maintainer review and design approval before a PR. Bug fixes
  need an issue and discussion of the proposed fix with maintainers first.
  External contributors should use GitHub issues; NVIDIA contributors may use
  GitHub or Linear. Do not invent access to an internal tracker.
- Contributors outside the development team may have **at most three open PRs,
  including drafts**. Recount live authored PRs immediately before any authorized
  publication and use the lower of the configured target and applicable live cap.
  Development-team membership is unverified; do not infer an exemption from NVIDIA
  employment, read access, or account credentials. No numeric Starfighter target is
  activated by this bootstrap.
- Do not open premature drafts. Explain dependencies and review order for related
  stacks, keep unrelated work separate, and inspect the actual base branch.
- Every PR commit requires DCO sign-off. For future authorized commit work, author
  and sign off as {{you.name}} <{{you.email}}>; GitHub login and fork owner
  are `{{you.github}}`. Checkouts belong under `{{you.checkouts}}`; do not assume
  a NeMo-Relay checkout or fork exists. No commit or remote was created here.
- Use documented branch prefixes and conventional commit titles under 72
  characters. Rebase onto current `main` before submission; add commits during
  review and do not force-push. Refresh policy before any history change.
- Preserve the template's Overview, two confirmation checkboxes, Details,
  reviewer starting point, and Related Issues. State what/why/how, actual testing,
  and breaking changes; never check a confirmation without evidence.
- At least one approving review and passing CI are required by CONTRIBUTING.
  Default CODEOWNER is `@nvidia/nemo-relay-developers`; administrators own
  CODEOWNERS changes, dependency approvers own attribution files, and docs also
  name docs reviewers. Actual protection rules remain unverified.
- Use authenticated `gh` for GitHub operations. This bootstrap verified reads
  only with effective repository permission READ. It permits no external writes,
  credential/configuration changes, or AI-generated community replies. A future
  run must independently establish its authority; upstream AGENTS requires
  explicit user approval for issue/PR creation, publication, and replies.
- Follow `SECURITY.md`: report vulnerabilities through NVIDIA PSIRT's private
  channel, never public GitHub issues or PRs.

## Architecture and ownership

- **Runtime**: `crates/core/` owns scope stacks, global and scope-owned middleware,
  managed tool/LLM calls, plugin installation, and queued observability dispatch.
  `crates/types/` owns shared contracts; `crates/plugin/` exposes plugin SDK types.
  `crates/adaptive/` and `crates/pii-redaction/` provide plugin behavior.
- **Execution**: active scope ownership determines visibility, cleanup and event
  parentage. Conditional guards run before request intercepts and execution
  intercepts. Request/response sanitizers affect event payloads. Preserve the
  distinction between real execution and sanitized observability.
- **Lifecycle**: awaited middleware participates in the call; event submission
  queues subscriber work. Use `flush_subscribers` or the binding equivalent when
  tests or shutdown must observe delivery. Preserve exporter teardown order and
  scope cleanup across async tasks and native threads. The shared-runtime guard
  rejects incompatible binding owners in one process.
- **Bindings**: Rust, Python and Node.js are primary supported surfaces. Python
  wrappers/integrations are in `python/nemo_relay/`, with PyO3 in `crates/python/`;
  N-API wrappers are in `crates/node/`. Experimental source-first Go under
  `go/nemo_relay/` uses the C ABI in `crates/ffi/`. Identify observable effects
  before adding binding edits or suites.
- **Hosts and extensions**: `crates/cli/` owns the executable, daemon, gateway,
  sessions, hooks, diagnostics and configuration. `crates/worker/` and
  `crates/worker-proto/` support out-of-process gRPC plugins; `python/plugin/`
  supplies Python worker support. Keep harness integrations under their existing
  integration directories instead of adding harness behavior to core.
- **Configuration and state**: API registration establishes runtime behavior;
  scope-local registrations die with the scope, global registrations require
  deregistration. Plugin objects/TOML configure reusable components. Event
  exporters can persist ATOF JSONL, ATIF trajectories or send OTLP traces; they
  do not replace the active scope stack as execution context.
- **Generated outputs and documentation**: `crates/ffi/build.rs` generates
  `nemo_relay.h` with cbindgen. Use protobuf-generation and Node build workflows
  for their outputs. `docs/` owns user content and examples; `fern/` owns site
  presentation and generated API references. Never hand edit generated artifacts.

## Design and coding conventions

Read relevant implementation and tests before changing it. Keep source and docs
SPDX headers; `SKILL.md` begins with YAML `name` and `description` frontmatter.
Use Rust/Python `snake_case`, C `nemo_relay_` prefixes, Go `PascalCase`, and Node
`camelCase`. Reuse the Rust `Json` alias and core `Result<T>`/`FlowError`, and
preserve tokio execution and callback/future lifetimes across bindings.
Update affected public docs/examples with behavior or package-name changes.
Sonar suppression markers need a written false-positive justification and
reviewer sign-off; prefer a code or analyzer fix.

## Toolchain and validation

Use current `justfile` and `just --list`, rather than assuming this snapshot's
recipes are permanent. Source manifests pin Rust **1.96.1**, edition 2024;
Python >=3.11 with uv/maturin; Node >=24.13.1 with npm 11.19.0; and Go **1.24**
in `go.mod`. CONTRIBUTING still says Go >=1.21: use the stricter manifest.
CI pins Node 24.21.0, Go 1.27.1, just 1.47.1, cargo-nextest 0.9.133 and
cargo-about 0.9.1 through `.github/ci-tool-versions.env`; refresh before setup.

| Changed surface | Source-prescribed validation |
| --- | --- |
| Rust runtime or CLI | Focused native test, then `just test-rust`; this uses locked cargo-nextest workspace tests with Python/Node crates excluded and isolated config |
| Python wrapper / PyO3 | Focused pytest/native test, then `just test-python`; integration suites are separate |
| LangChain / Google ADK | Affected focused tests, then `just test-python-langchain` / `just test-python-google-adk` as applicable |
| Python plugin | Use `just test-python-plugin` and relevant worker/E2E recipe for changed behavior |
| Node.js | Focused tests, then `just test-node`, including affected native/wrapper contracts |
| Go / FFI | Focused Go tests, then `just test-go`, which builds the release FFI library |
| Public runtime contract | Add only the binding suites whose exposed behavior changes |
| Docs site or executable examples | `just docs` regenerates API references and checks Fern/links; add affected example checks |
| Packaging, generated outputs, dependencies | Affected build/package/generation checks, lockfile/license/attribution checks and relevant hooks |
| Prose/comments/mechanical metadata | Proportional checks; language suites only if observable executable/build behavior changes |

Source setup documents `uv sync`, pre-commit installation, and `just build-rust`,
`just build-python`, `just build-node`. These can install dependencies and have
not been executed here. For authorized staged changes use `uv run pre-commit run`;
reserve `--all-files` for explicit requests, release preparation or reproducing
CI. Hooks cover Ruff/ty, rustfmt/clippy, Go tools, link checks, generated headers,
lockfiles and dependency audits. Do not skip always-run dependency checks.
Run `git diff --check`. This bootstrap found no `just`, Cargo or Go executable;
no upstream build, test or docs command is claimed as passed.

## Issue selection

- Resume contribution work explicitly and configure a target before selecting work.
- Verify maintainer discussion or design approval required for the change.
- Read issue bodies/comments and search PRs by issue number, distinctive title,
  error text and affected paths; a single issue-number search proves no vacancy.
- Recheck open quick-start CI #1485, OpenClaw quick-start #1331 and endpoint
  session-filter #1009 work for overlap; these are snapshot evidence, not claims.
- Check actual branch/base and existing fixes before starting or reviving work.
- Recount all authored open PRs, including drafts, against the applicable cap.

## Ordered readiness categories

Determine required and conditional checks from the current PR and live rules;
workflow presence alone does not establish branch protection.

1. **Local validation**: focused behavior proof, affected canonical suites, hooks,
   generated outputs/docs and accurate proof limits.
2. **Hosted CI**: Build pull request/CI Pipeline, Changes/Detect, Check/Run,
   applicable Rust, Python, Node.js, Go, license, package/smoke and Fern lanes.
   Inspect `.github/ci-path-filters.yml` and conditionals; a skipped job is no proof
   of an affected surface. These workflows skip jobs when run inside forks;
   fork PRs targeting upstream remain eligible.
3. **Runner and NVSkills gates**: inspect NVIDIA runner validation, Request
   NVSkills CI and its resulting current-head checks. The workflow delegates to
   another repository; that implementation and required gate set were not
   inspected within this single-repository bootstrap. Missing permission or
   execution is a blocker, never a pass.
4. **Review and contribution**: DCO, accurate PR template, resolved human and
   CodeRabbit findings, applicable CODEOWNER/approving reviews, compatible base,
   cap and issue/design gates. Observe CodeRabbit draft behavior instead of
   treating a draft's skipped review as clearance.

Append shared RFR, RFM, Overall Status and Next Action Item rows for PR reports.
Bootstrap establishes none of these PR readiness states and authorizes no dispatch.

## Trigger phrases

- bootstrap nemo-relay
- setup nemo-relay
- status nemo-relay
- repair nemo-relay
- launch nemo-relay
- learn nemo-relay
- train nemo-relay

Contribution commands follow the [queue policy](references/queue-policy.md) cap.
