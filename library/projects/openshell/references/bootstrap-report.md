# OpenShell bootstrap report

Snapshot: 2026-12-10 UTC, `main` at `f9d5058e0cd312b6b64144b63c6caa25cbcc06f4`
(committed `2026-12-10T04:37:21Z`, `pushed_at` `2026-12-10T06:04:26Z`).
Canonical repository: https://github.com/ai-openshell/openshell

## Observed contribution contract

- **Identity:** Public, non-fork, non-archived CNCF repository (`README.md`
  notes development moved to `ai-openshell/openshell` from NVIDIA; 22,370
  stars, 2,213 forks, 906 open issues/PRs at snapshot). Primary language: Rust.
  License: `Apache-2.0` (`LICENSE`). Default branch: `main`. Native Windows
  development lives on the `windows` branch (`WINDOWS.md`, `CONTRIBUTING.md`).
  Community profile health: 87% (`CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`,
  `LICENSE`, `README.md`, `.github/PULL_REQUEST_TEMPLATE.md`). Issues and
  Discussions are enabled.
- **No per-author numeric PR cap found:** Inspected `CONTRIBUTING.md`,
  `AGENTS.md`, `GOVERNANCE.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and checked
  `.github/pr-limits.json` (HTTP 404). Live upstream per-author cap is
  **Unknown**; recheck before any publication.
- **Mandatory issue acceptance for external contributors:** `CONTRIBUTING.md`
  ("First-Time Contributors", "Accepted Work", "Pull Requests"), `AGENTS.md`,
  and `.github/workflows/pr-issue-acceptance.yml`
  (`tasks/scripts/check_issue_acceptance.cjs`) require authors without
  `WRITE`, `MAINTAIN`, or `ADMIN` access to link at least one issue in
  `ai-openshell/openshell` via `Fixes #NNN` or `Closes #NNN`, and every linked
  issue must carry `state:accepted`. Applies to drafts as well. `CONTRIBUTING.md`
  also defines "accepted work" for non-maintainers as closing a
  `state:accepted` issue where the PR author is the issue's submitter or a
  current assignee (evaluated by `.agents/agents/labeler/bin/acceptance.py`).
- **DCO & commit rules:** Organization ruleset `dco` (`26547245`) enforces the
  `DCO` status check (`integration_id: 1861`) on `main`. Every commit needs a
  `Signed-off-by` line (`DCO`, `CONTRIBUTING.md`). Conventional Commits are
  required (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`).
  Branch naming convention:
  `<type>/<issue-id>-<short-description>/<github-username>`. Cryptographic
  commit signing applies to org members and collaborators (`CI.md`).
- **AI policy (`CONTRIBUTING.md`, `AGENTS.md`):** OpenShell is agent-first
  (agents are encouraged and `.agents/skills/` are provided), but **human
  understanding is mandatory**: submitting agent-generated code you cannot
  explain results in PR closure and repeat offenders are blocked. Never mention
  Claude or any AI agent in commits, PR descriptions, or issues (no
  `Co-Authored-By` or "Generated with" footers).
- **Rulesets on `main` (inspected via `gh api repos/ai-openshell/openshell/rulesets/<id>`):**
  - `dco` (`26547245`, org): requires `DCO` status check.
  - `main-integrity` (`26054919`, org): blocks deletion and force-push;
    requires 1 approving review, dismisses stale reviews on push, requires code
    owner review and extra approval for unattributed changes.
  - `main` (`13332227`, repo): requires linear history, 1 approving review
    (dismiss stale reviews, code owner review), merge queue (`SQUASH`,
    `ALLGREEN`, 1-5 entries, 60m timeout), and 6 required status contexts:
    `OpenShell / Maintainer Approval`, `OpenShell / Helm Lint`,
    `OpenShell / Frozen Paths`, `OpenShell / E2E`, `OpenShell / Branch Checks`,
    `OpenShell / Trivy Changes`.
  - `docs-website` (`17338395`, repo): protects `refs/heads/docs-website`.
  - Classic branch protection endpoint (`/branches/main/protection`) returns
    404 (rulesets are authoritative).
- **Maintainer & code-owner approvals:** `OpenShell / Maintainer Approval`
  (`.github/workflows/maintainer-approval.yml`) reads `MAINTAINERS.md` from
  `main` and accepts approval from a listed maintainer (14 maintainers at
  snapshot), or from `gator-review-bot` ONLY on maintainer-authored PRs where
  every commit is authored and validly signed by a listed maintainer.
  `.github/CODEOWNERS` assigns `@ai-openshell/maintainers` to
  `.github/workflows/`, `.github/actions/`, `.github/CODEOWNERS`,
  `.github/zizmor.yml`, `.github/frozen-paths.toml`, `MAINTAINERS.md`,
  `REVIEWERS.md`, `.agents/agents/labeler/`, `.agents/skills/label-issue`, and
  enforcement scripts under `tasks/scripts/`.
- **Reviewer routing & maintainer edits:** `.github/workflows/review-readiness.yml`
  (`tasks/scripts/check_review_readiness.py`) labels newly opened accepted work
  with `state:accepted` and routes reviewers from `REVIEWERS.md` once a PR is
  ready and has one `area:*` label plus relevant `topic:*` labels. It fails
  ready PRs from personal forks that have `maintainer_can_modify=false`.
- **Frozen paths:** `.github/workflows/frozen-paths.yml` and
  `.github/frozen-paths.toml` block PRs adding or modifying files in desktop
  compute driver paths (`crates/openshell-driver-{docker,podman,vm}`,
  `crates/openshell-container-runtime`, `e2e/configs/gateway/{docker,podman}.toml`,
  `tasks/vm.toml`, `tasks/scripts/vm`, `.github/workflows/release-vm-kernel.yml`,
  `tests/suites/drivers/{docker,podman}/{Cargo.toml,tests}`) while those move to
  `ai-openshell/desktop` (#5200). Maintainers can bypass with `tmp:migrate`.
- **Stale policy (`CONTRIBUTING.md`):** Issues get `state:stale` after 28 days
  and close after 14 more days; PRs get `state:stale` after 14 days and are not
  auto-closed.
- **Security policy (`SECURITY.md`):** Private reporting via GitHub Security
  Advisories (`https://github.com/ai-openshell/openshell/security/advisories/new`)
  using `.agents/skills/create-security-advisory/assets/advisory-template.md`;
  never public issues/PRs. Supported release lines: latest stable minor (N) and
  previous stable minor (N-1).

## GitHub access path

- **`gh auth status`:** Authenticated on `github.com` as the contributor
  account (HTTPS, active token with scopes `gist`, `read:org`, `read:project`,
  `repo`, `workflow`).
- **Repository access:** `permissions` on `ai-openshell/openshell` are
  `pull: true`, `push: false`, `triage: false`, `maintain: false`, `admin: false`;
  `allow_forking: true`. The contributor account already has a fork of
  `ai-openshell/openshell` (default branch `main`).
- **Reads verified via `gh`:** repository metadata, community profile, org and
  repo rulesets, commit HEAD, root and recursive git trees, raw file contents
  at pinned SHA, labels, merged/closed/open PR lists, PR check rollups, reviews
  and comments, and open issues.
- **Denied / absent reads:** `/branches/main/protection` (404; uses rulesets),
  `.github/pr-limits.json` (404; absent).
- **Writes / transport / local build:** No external writes were performed, Git
  push transport was not probed, and no local clone or build command was run
  during this bootstrap. No GitHub connector/MCP was used.

## Architecture and ownership map

Observed from `Cargo.toml`, `AGENTS.md`, `CONTRIBUTING.md`, `proto/`, `deploy/`,
and the recursive repository tree at `f9d5058e0cd312b6b64144b63c6caa25cbcc06f4`:

- **Entry points:**
  - `crates/openshell-cli/`: `openshell` CLI binary (`scripts/bin/openshell`
    dev wrapper builds and runs `target/debug/openshell`).
  - `crates/openshell-gateway/`: `openshell-gateway` binary composing
    `openshell-server` with compiled-in first-party compute drivers (selected
    via feature flags such as `driver-launcher`, `compute-driver-kubernetes`,
    `compute-driver-mxc`, `defaults-without-telemetry`).
  - `crates/openshell-supervisor/`: `openshell-supervisor` runtime binary
    (gateway session, policy evaluation, credentials, upstream networking).
  - `crates/openshell-sandbox/`: `openshell-sandbox` capability-free workload
    launcher, process identity, and seccomp-mediated I/O binary.
  - `crates/openshell-prover-cli/`: standalone local policy boundary checker
    (CI verifies it has no control-plane crate dependencies).
  - `crates/openshell-tui/`: ratatui terminal UI dashboard.
- **Modules and ownership boundaries:**
  - **Control plane & API:** `crates/openshell-server/` (gRPC API, sandbox
    lifecycle, SQLite/PostgreSQL persistence via SQLx, auth boundary),
    `crates/openshell-sdk/` (async Rust gRPC client with TLS, OIDC refresh,
    edge tunnel), `crates/openshell-bootstrap/` (gateway registration, auth
    tokens, mTLS bundles), `crates/openshell-gateway-interceptors/`,
    `crates/openshell-credential-issuer/`, `crates/openshell-providers/`,
    `crates/openshell-core/`.
  - **Supervision & isolation:** `crates/openshell-supervisor-control/` (shared
    supervisor assignment/recovery controller),
    `crates/openshell-supervisor-network/` (L4/L7 proxy, policy DNS, provider
    credential injection), `crates/openshell-supervisor-process/` (lifecycle,
    namespaces, bypass monitoring), `crates/openshell-supervisor-middleware/` +
    `crates/openshell-supervisor-middleware-builtins/`,
    `crates/openshell-isolation-interface/`, `crates/openshell-sandbox-backend/`,
    `crates/openshell-binary-identity/`, `crates/openshell-vfio/`.
  - **Policy & verification:** `crates/openshell-policy/`,
    `crates/openshell-policy-schema/` (dependency-light YAML/JSON DTOs),
    `crates/openshell-policy-runtime-interface/` (engine-neutral contracts),
    `crates/openshell-prover/` (Z3-linked policy verification), and experimental
    Cedar crates (`crates/openshell-policy-cedar*`, only linked under
    `--features experimental`).
  - **Drivers:** In-process Kubernetes compute (`openshell-driver-kubernetes`)
    and credential drivers (`openshell-driver-kubernetes-secrets`,
    `openshell-driver-vault`, `openshell-driver-db-credstore`), plus
    `openshell-driver-launch` and `openshell-driver-sdk` for subprocess drivers.
    Desktop drivers (`openshell-driver-{docker,podman,vm}`,
    `openshell-container-runtime`) remain in tree but are frozen for migration
    to `ai-openshell/desktop` (#5200). Windows MXC driver lives on the
    `windows` branch.
  - **Security & observability:** `crates/openshell-crypto/` (mandatory crypto
    facade supporting `aws-lc` default and dynamic system `openssl` backend),
    `crates/openshell-extension-core/`, `crates/openshell-spiffe/`,
    `crates/openshell-spire/`, `crates/openshell-ocsf/` +
    `crates/openshell-ocsf-validate/` (OCSF v1.8.0), `crates/openshell-otel/` +
    `crates/openshell-otel-test-support/`.
  - **Out-of-repo SDKs (`AGENTS.md`, `README.md`):** Go SDK
    (`ai-openshell/sdk-go`), Python SDK (`ai-openshell/sdk-python`), TypeScript
    SDK (`ai-openshell/sdk-typescript`). Core `pyproject.toml` is tooling-only
    (`package = false`).
- **Interfaces, state, configuration, and extension points:**
  - `proto/` (`buf.yaml` module `buf.build/openshell/core`): public gRPC
    contracts (`openshell.proto`, `sandbox.proto`, `compute_driver.proto`,
    `credential_driver.proto`, `driver_launch.proto`, `extension.proto`,
    `gateway_interceptor.proto`, `isolation_backend.proto`,
    `supervisor_host.proto`, `supervisor_middleware.proto`, etc.); internal
    storage protos live in `crates/openshell-server/proto/`.
  - `providers/*.yaml`: built-in provider profile definitions (Anthropic, AWS,
    Codex, Claude Code, Cursor, GitHub, GitHub App, Google Cloud/Vertex,
    NVIDIA, OpenAI, OpenRouter, PyPI, etc.).
  - `deploy/`: Dockerfiles (`deploy/docker/`), Helm charts
    (`deploy/helm/{openshell,openshell-workspace}`), K8s manifests, Grafana
    monitoring mixin (`deploy/openshell-mixin/`), DEB/RPM/SBOM packaging.
  - `docs/` + `fern/`: Fern-published documentation (`docs/` is source of
    truth; `docs/index.yml` controls nav).
  - `skills/` (public user skills) vs `.agents/` (internal contributor skills
    and `gator` / `labeler` / `principal-engineer-reviewer` agent runtimes).
  - Generated/checked artifacts: Helm chart READMEs (`mise run helm:docs`),
    `mise.lock` (`mise lock`), sub-workspace `Cargo.lock` alignment
    (`tasks/scripts/check_cargo_lockfile_alignment.py`), monitoring mixin
    dashboards (`mise run monitoring:generate`).

## Design, coding, and testing conventions

- **Stated guidance (`AGENTS.md`, `STYLEGUIDE.md`, `Cargo.toml`, `clippy.toml`, `deny.toml`):**
  - Workspace Rust lints warn on `unsafe_code`, `rust_2018_idioms`,
    `trivial_casts`, `trivial_numeric_casts`, `unused_lifetimes`,
    `unused_qualifications`, plus Clippy `all`, `pedantic`, and `nursery` (with
    targeted allows in `Cargo.toml`); CI runs Clippy with `-D warnings`.
  - Raw `tokio::net::TcpStream::connect` and `std::net::TcpStream::connect` are
    disallowed by `clippy.toml`; dial through
    `openshell_core::net::connect_tcp_nodelay_best_effort` or
    `connect_std_tcp_nodelay_best_effort`, and set nodelay on accepted TCP
    streams.
  - First-party crypto must route through `openshell-crypto`; `deny.toml` bans
    direct use of `ring`, `aws-lc-rs`, `openssl`, `sha2`, `hmac`, `rsa`, etc.
    outside listed wrappers, and forbids `openssl-src` (vendored OpenSSL).
  - `stacker` has `deny-multiple-versions = true` because Cedar's stack checks
    rely on a single shared thread-local.
  - Observable sandbox events use OCSF builders + `ocsf_emit!()` (in
    `openshell-supervisor-network`, `crate::telemetry::egress_emit!` /
    `emit_decision`; Clippy rejects direct `ocsf_emit!`). Policy decisions must
    record `policy_generation`. Security alerts dual-emit a domain event and a
    `DetectionFindingBuilder`. Never log secrets or query strings.
  - New source files start with only `SPDX-License-Identifier: Apache-2.0` (no
    `SPDX-FileCopyrightText` on new files; preserve existing ones).
  - CLI output style (`STYLEGUIDE.md`): cyan+bold primary headings, blank line
    after heading, 2-space indented key-value rows, dimmed field keys.
  - Tests (`TESTING.md`): unit tests inline in `#[cfg(test)]`, integration
    tests in `crates/*/tests/*_integration.rs`, async via `#[tokio::test]`,
    ephemeral TCP servers bind port `0` and keep the listener alive; new E2E
    tests go in `tests/suites/{conformance,features,drivers,continuity}` using
    `#[testkit::test]`, never in legacy `e2e/rust/`.
- **Current accepted pattern:**
  - PRs follow `.github/PULL_REQUEST_TEMPLATE.md` with concise `Summary`,
    `Related Issue` (`Closes #NNN`), bulleted `Changes`, and actual `Testing`
    notes (#6333, #6351, #6412). Conventional Commit titles are used uniformly
    across the 25-PR merged sample.
  - Feature/bug PRs include focused unit or suite tests and update docs/Helm
    snapshots in the same PR (#6400, #6412, #6351).

## Technology and toolchain map

- **Languages & runtimes:**
  - Rust `1.95.0` (`rust-toolchain.toml`, edition `2024`, `rust-version = "1.95"`
    in `Cargo.toml`).
  - Python `3.14.5` in `mise.toml` (`requires-python = ">=3.11"` in
    `pyproject.toml`), managed with `uv` `0.10.12` (`uv.lock`), formatted/linted
    with `ruff`, type-checked with `ty`, tested with `pytest`/`unittest`.
  - Node `24.15.0` (`mise.toml`) for `markdownlint-cli2`, Mermaid linting, and
    Fern docs checks.
  - Nix flakes (`flake.nix`, `flake.lock`, Cachix `https://openshell.cachix.org`)
    supplying dev shells, `tmachine`, `openshell-test-runner`, `actionlint`,
    `zizmor`, protobuf compatibility checker, and artifact builds.
  - Z3 (system `libz3` / Nix static Z3 / `--features vendored-z3`) required by
    `openshell-prover`, `openshell-server`, and `openshell-gateway`.
- **Task runner & tools (`mise.toml`, `tasks/*.toml`):** `mise` (`>=2026.9.9`),
  `cargo-nextest` `0.9.143`, `cargo-deny` `0.20.2`, `cargo-about` `0.8.4`,
  `cargo-zigbuild` `0.22.3`, `sccache` `0.16.0`, `protoc` `29.6`, `buf`
  `1.72.0`, `helm` `4.2.0`, `helm-docs` `1.14.2`, `kubectl` `1.36.1`, `kind`
  `0.31.0`, `k3d` `5.8.3` (macOS), `skaffold` `2.20.0`, `syft` `1.44.0`.
- **Key CI & local command sources:**
  - `tasks/ci.toml`: `mise run ci`, `mise run lint`, `mise run fmt`,
    `mise run check`, `mise run pre-commit`.
  - `tasks/rust.toml`: `rust:check`, `rust:lint`, `rust:format:check`,
    `rust:lockfiles:check`, `rust:deny:policy`, `rust:verify:telemetry-off`,
    `rust:verify:defaults-without-telemetry`, `rust:verify:system-ca-roots`.
  - `tasks/test.toml`: `test:rust`, `test:rust:postgres`, `test:python-scripts`,
    `test:gator`, `e2e:testkit`, `e2e:docker`, `e2e:podman`, `e2e:kubernetes*`,
    `e2e:vm`, `e2e:mcp`.
  - `tasks/helm.toml`, `tasks/python.toml`, `tasks/markdown.toml`,
    `tasks/proto.toml`, `tasks/docs.toml`, `tasks/license.toml`.
- **Environment proof:** Not executed during bootstrap (read-only metadata and
  source inspection via `gh`; no clone or local compile attempted).

## Merged PR patterns

Sampled 25 recent merged PRs (2026-12-06 to 2026-12-10; detailed check/review
inspection on #6400, #6333, #6412, #6351):

- **Heavy maintainer velocity plus accepted external fixes:** Most merged PRs
  are from maintainers (`TaylorMutch`, `matthewgrossman`, `elezar`, `krishicks`,
  `FrostGod`, `sjenning`, `drew`, `mrunalp`, `alangou`, `johntmyers`), alongside
  non-maintainer contributions that linked accepted issues (e.g., #6400 by
  `hgsmn` closing #6397, +129/-2 across 8 files, reviewed and merged in ~7h by
  `TaylorMutch`; #6333 and #6332 by `ashwind-nvidia` closing #6286/#6285,
  merged by `drew`).
- **Consistent conventions:** 100% of sampled merged PRs use Conventional
  Commit titles and the `<type>/<issue-id>-<slug>/<login>` branch convention
  (with issue ID omitted only for maintainer CI/build fixes).
- **Required gates observed on merged PRs:** Every inspected merged PR passed
  `DCO`, `OpenShell / Branch Checks`, `OpenShell / Helm Lint`,
  `OpenShell / Frozen Paths`, `OpenShell / E2E` (green even when `test:e2e` was
  not applied), `OpenShell / Trivy Changes`, `OpenShell / PR Issue Acceptance`,
  and `OpenShell / Maintainer Approval`.
- **E2E label usage:** `test:e2e` is applied selectively (~10 of 25 merged PRs)
  for runtime, driver, persistence, dependency, or CI/tmachine changes; docs and
  narrow config PRs (#6419, #6414, #6400, #6351) merge without `test:e2e`.
- **Gator review bot:** `gator-review-bot` participates in PR reviews (labels
  `gator:in-review`, `gator:merge-ready`, `gator:blocked`, `gator:watch-pipeline`)
  and validates findings with structured summaries; human maintainer approval
  remains mandatory for non-maintainer PRs.

## Closed-unmerged PR patterns

Sampled recent closed-unmerged PRs with direct comment/state evidence:

- **Moved to `ai-openshell/desktop` (frozen paths):** #6187 (author closed and
  reopened as `ai-openshell/desktop#18`), #6056 (`elezar` flagged `Frozen
  Paths` and ported the exact commits to `ai-openshell/desktop#26`).
- **Duplicate / already fixed:** #6072 (`TaylorMutch`: "Closing since #5960 was
  merged for the same issue").
- **Superseded / folded into another PR by author:** #6336 ("Superseded by
  #6411"), #6331 (approach dropped in favor of #6336), #6216 ("Folded into
  #6219"), #6057 ("Folded into #6056").
- **Invalid / off-policy change:** #6341 ("Replace Apache License with Creative
  Commons License", no issue, no labels, closed same day).
- **Stale cleanup:** Batch closure on 2026-12-07 of old Aug/Jul 2026 PRs with
  `state:stale` (#2846, #2784, #2701, #2646, #2645, #2644, #2344, #2168, #2964,
  #2961, #2938) and #5262 (stale).
- **Historical contributor PR (#2030, 2026-06-27):** Closed automatically by a
  legacy vouch-request bot when the repo lived at `NVIDIA/OpenShell`. That
  vouch system is no longer in `CONTRIBUTING.md` or `.github/workflows/`; it
  was replaced by the `state:accepted` issue gate (`pr-issue-acceptance.yml`).
- **Unknown closure reasons:** #6304 (draft by `purp`) and #6209 (by `pimlock`)
  had no explanatory closure comments.

## Open work and overlap (snapshot)

- **Open outside-contributor PRs show the real gating friction:**
  - #6426 (`eleqtrizit`): `OpenShell / PR Issue Acceptance` FAILURE (linked
    #6415 is `state:triage-needed`), `OpenShell / Frozen Paths` FAILURE, and
    `Branch Checks` / `Helm Lint` PENDING waiting for maintainer workflow
    approval.
  - #6281 (`n1hility`): `OpenShell / PR Issue Acceptance` FAILURE until rerun
    after #6280 received `state:accepted`; `Branch Checks` / `Helm Lint`
    PENDING.
  - #6425 (`ericcurtin` for #6349), #6380 (`jelmersnoeck`), #6372
    (`ericcurtin`, overlaps #6380 on RFC 8707 token exchange), #6265
    (`startGalway` for #6267): `Branch Checks` / `Helm Lint` PENDING awaiting
    maintainer workflow approval.
- **`good first issue`:** 0 open issues at snapshot.
- **`state:accepted` open issues:** Active issues exist (e.g., #6393, #6381,
  #6363, #6362, #6361, #6360, #6359, #6358, #6355, #6349, #6339, #6297, #6296,
  #6282, #6280, #6267, #6245, #6235, #6234, #6233), but most are already
  assigned to maintainers or have open PRs (#6349 -> #6425, #6280 -> #6281,
  #6267 -> #6265, #6393 -> #6416). Always check issue comments, assignees, and
  PR search before treating any `state:accepted` issue as available.

## Rules for the project skill

- Require `state:accepted` on every linked issue before starting work or opening
  a PR, and verify submitter/assignee/overlap status.
- Reject any issue whose fix modifies `.github/frozen-paths.toml` desktop
  driver paths or belongs in `ai-openshell/{desktop,sdk-go,sdk-python,sdk-typescript}`.
- Enforce Conventional Commits, `<type>/<issue-id>-<slug>/<login>` branch
  names, DCO `--signoff`, `maintainer_can_modify=true`, Apache-2.0 SPDX-only
  headers on new files, and zero AI attribution in commits/PRs/comments.
- Follow `openshell-crypto`, `clippy.toml` TCP nodelay, OCSF logging, and
  coupled docs/Helm/skill update obligations from `AGENTS.md`.
- Keep all source-derived local build/test commands provisional until verified
  in an isolated checkout, and expect maintainer workflow approval delays on
  fork PRs.

## Unknowns and refresh triggers

- Whether any per-author open-PR numeric cap exists internally or will be added
  to `CONTRIBUTING.md`. Recheck before every Launch/Train run and before each
  publication.
- Whether `Codex Compatibility Review` is re-enabled in `branch-checks.yml`
  (temporarily disabled with `if: ${{ success() && false }}` at snapshot).
- Whether `OpenShell / PR Issue Acceptance` is added to the `main` branch
  ruleset's required status list (currently enforced as a PR workflow job and
  policy rule, not listed in ruleset `13332227`'s 6 required contexts).
- Whether local macOS ARM64 execution of `mise run ci`, `nix develop`, and Z3
  linking succeeds cleanly on this workstation (not tested during bootstrap).
- Completion of the desktop-driver migration to `ai-openshell/desktop` (#5200)
  and removal/change of `.github/frozen-paths.toml`.
- Refresh this profile whenever `CONTRIBUTING.md`, `AGENTS.md`, `CI.md`,
  `TESTING.md`, `.github/frozen-paths.toml`, `branch-checks.yml`,
  `required-ci-gates.yml`, or the `main` rulesets change.

## Registry decision

Added `OpenShell` (`ai-openshell/openshell`) to
`library/references/project-contribution-limits.md` as `untracked` with
**Dashboard visible**, so Starfighter displays the project with contributions
paused. This bootstrap did not authorize contributions, pushes, PRs, or
schedules.
