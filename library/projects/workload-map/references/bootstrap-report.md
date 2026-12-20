# Workload Map bootstrap report

Snapshot: 2026-12-19 UTC, [main at `8d40d03d2e9cde98a5143374a492b5c77113b203`](https://github.com/dsx-ai-factory/workload-map/commit/8d40d03d2e9cde98a5143374a492b5c77113b203)
Canonical repository: https://github.com/dsx-ai-factory/workload-map

## Identity and access

[Repository metadata](https://api.github.com/repos/dsx-ai-factory/workload-map)
showed a public, forkable, active GitHub repository with an
[Apache-2.0 license](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/LICENSE). The [rename notice](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/README.md)
explains why the API still uses Karta. Authenticated `gh` read the main
revision, complete tree, pinned source archive, rules, issues, reviews and PRs.
The contributor account has pull access only. No connector, login flow,
write test, fetch or push was used. Fork permissions and Git transport remain
untested. The [queue policy](queue-policy.md) records the paused starting state.

## Contribution contract

- [Governance](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/GOVERNANCE.md) limits the project to workload structure.
  Scheduling and lifecycle belong to consumers. Maintainers seek consensus.
  Check [MAINTAINERS.md](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/MAINTAINERS.md), [OWNERS](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/OWNERS) and
  [CODEOWNERS](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/CODEOWNERS) separately. The last covers all paths.
  Follow the [conduct policy](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/CODE_OF_CONDUCT.md). Vulnerabilities go
  privately to NVIDIA PSIRT under [SECURITY.md](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/SECURITY.md).
- [CONTRIBUTING.md](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/CONTRIBUTING.md) invites fork PRs against `main`.
  The [forms](https://github.com/dsx-ai-factory/workload-map/tree/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/ISSUE_TEMPLATE) cover bugs, enhancements and new
  or corrected docs. Wait for agreed scope and assignment. Every human PR
  needs a closing link to an open issue assigned to its author in the
  [template](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/PULL_REQUEST_TEMPLATE.md). The [workflow](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/pr-issue-gate.yaml)
  uses trusted default-branch code on open, edit and reopen. The
  [gate](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/hack/pr-issue-gate/main.go) only closes when `PR_GATE_ENFORCE`
  is true. A writer's reopen ends the check. [#888](https://github.com/dsx-ai-factory/workload-map/pull/888#issuecomment-7824066232)
  demonstrates actual enforcement. The [KEP process](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/docs/keps/README.md)
  asks for a non-closing proposal link. No automatic exception was found.
  Resolve this discrepancy with maintainers before a proposal PR.
- [Agent guidance](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/AGENTS.md) and the contributor guide require real-name
  DCO 1.1 sign-off, cryptographic signing and Conventional Commits. AI assistance
  is allowed, with co-author trailers reserved for humans. No separate CLA or
  numeric author cap was found in those guides, the template or the tree.
  [DCO](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/dco.yaml) checks the sign-off format on each
  non-merge commit in the PR range. Check signatures independently.
- The [live main rules](https://api.github.com/repos/dsx-ai-factory/workload-map/rules/branches/main)
  require signatures, `CI`, `dco`, one approval and code owner review, with
  squash as the allowed merge method. They also flag extra approval for
  unattributed changes and prohibit branch names containing `RUN-[0-9]+`.
  Maintainers aim for an initial response within five business days.

## Architecture and ownership

The [architecture guide](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/docs/about/architecture-overview.md) describes
how a cluster definition takes precedence over a built-in for the same group,
version and kind. The following paths show where that behavior is consumed.

1. The cluster-scoped [Karta API](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/pkg/api/runai/v1alpha1/types.go)
   and built-in [catalog](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/pkg/catalog/catalog.go) describe
   component structure. A [factory](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/pkg/resource/component_factory.go)
   pairs the definition with a Kubernetes object. Its [accessor](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/pkg/resource/accessor.go)
   reads and updates fields through jq. [tree.Build](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/pkg/tree/builder.go)
   validates the definition, walks instances and exposes the root's children.
   Test that shape before changing traversal or selector semantics.
2. The [operator](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/operator/cmd/main.go) runs [admission](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/operator/pkg/webhook.go)
   and [reconciliation](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/operator/pkg/controller.go). It validates root
   uniqueness on create and persists labels and `Validated`, `CRDExists` and
   `Ready` conditions on definitions. [Helm values](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/charts/karta/values.yaml)
   control installation. Generate CRDs from API types and catalog YAML from
   builders. The [recording guide](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/test/e2e/recorder/README.md) and
   [review guidance](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.coderabbit.yaml) require real state transitions.
3. [kli](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/cli/cmd/kli/main.go) starts a [Cobra command](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/cli/cmd/root.go)
   with [Viper configuration](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/cli/cmd/config.go) including `KARTA_CONFIG`.
   The [Headlamp entrypoint](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/headlamp-plugin/src/index.tsx) uses the
   browser engine via [Go bindings](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta-wasm/bindings.go). Keep the
   [TypeScript interface](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/headlamp-plugin/src/lib/karta/karta.types.ts)
   and serialized results consistent.
4. The [exporter](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/dsx-workload-exporter/cmd/main.go) collects workload
   and pod results in an [in-memory store](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/dsx-workload-exporter/pkg/store/README.md)
   keyed by UID. Readers share immutable snapshots. The [application](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/dsx-workload-exporter/pkg/app/application.go)
   manages the controller, OpenTelemetry provider, Prometheus and health endpoints.
   Check shutdown and stale results when changing discovery or metric ownership.

## Toolchain and verification limits

- The [root module](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/go.mod) has no packages. Use the [SDK module](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/karta/sdk/go.mod)
  and component modules with Go 1.27.5. The [Makefile](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/Makefile) disables
  workspaces, controls code generation, license checks, gofmt, vet, [golangci-lint](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.golangci.yml),
  tests and build tools. The SDK must remain independently consumable.
  Keep tests beside Go code and use recorded fixtures for catalog states.
- [PR CI](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/ci.yaml) runs the presubmit, separate Helm,
  shell and image lock checks, the [npm plugin](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/headlamp-plugin/package.json)
  and conditional exporter tests. Operator E2E runs only on branch pushes.
  Use [pinned Kind and kubectl versions](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/hack/e2e/global.env). See
  [validation commands](../SKILL.md#validation-and-ci) for the exact targets.
- Follow [docs guidance](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/docs/AGENTS.md) for Fern navigation. [Fern Check and input collection](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/fern-docs-preview-build.yaml)
  precede the [token-backed preview](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/fern-docs-preview-comment.yaml).
  Keep preview credentials outside PR execution. [Renovate validation](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/renovate-validate.yaml)
  is path-filtered. [Image and chart publication](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/push-artifacts.yaml)
  runs on main pushes or released versions. The [stale workflow](https://github.com/dsx-ai-factory/workload-map/blob/8d40d03d2e9cde98a5143374a492b5c77113b203/.github/workflows/stale.yaml)
  marks inactive items after 90 days and closes after 30 more, exempting `lifecycle/frozen`.
- The bounded `make help VERSION=0.0.0-main-8d40d03` probe on the pinned archive
  listed the expected SDK, gate, replay, plugin and Helm targets. This verifies
  target discovery only. No application build, cluster run, full presubmit,
  remote rerun or signed contribution was attempted. The archive lacks project
  Git history for range and clean-tree checks.

## PR outcomes and overlap

On 2026-12-19 the [open PR list](https://github.com/dsx-ai-factory/workload-map/pulls) returned 17 entries and the
[issue list](https://github.com/dsx-ai-factory/workload-map/issues) returned 83 open issues. An all-state author query
returned no PRs for the contributor account. These counts are a snapshot.

| Merged into main (UTC) | Scope and review evidence |
| --- | --- |
| [#868](https://github.com/dsx-ai-factory/workload-map/pull/868) on Dec 16 | Kept gate logic, tests, workflow, template and docs together. Linked #839, reported `make check-pr-issue-gate` and received approval the same day. |
| [#837](https://github.com/dsx-ai-factory/workload-map/pull/837) on Dec 17 | Added pod attribution through Go, WASM and TypeScript. Opened Dec 15, approved Dec 16. Described limitations and exercised binding tests outside `make check`. [Review](https://github.com/dsx-ai-factory/workload-map/pull/837#discussion_r4928318186) challenged timeout assumptions. |
| [#883](https://github.com/dsx-ai-factory/workload-map/pull/883) on Dec 17 | Changed only npm manifest and lockfile, explained compatibility risk and named the plugin tests, lint, build and Storybook gap. |
| [#880](https://github.com/dsx-ai-factory/workload-map/pull/880) on Dec 17 | Changed project prose while retaining Karta code names. Explained the unchecked presubmit box for a docs-only diff. |

These examples used focused descriptions, related issues and checklists.
None had a common PR label or established an exemption from presubmit rules.

| Closed without merge | Evidence |
| --- | --- |
| [#888](https://github.com/dsx-ai-factory/workload-map/pull/888#issuecomment-7824066232) | Closed for missing assignment despite a link to #887. |
| [#863](https://github.com/dsx-ai-factory/workload-map/pull/863#issuecomment-7779171824) | Maintainer broadened #854 to the shared SDK. Earlier [assignment](https://github.com/dsx-ai-factory/workload-map/pull/863#issuecomment-7769336369) and [sign-off](https://github.com/dsx-ai-factory/workload-map/pull/863#issuecomment-7778802250) concerns were separate. |
| [#840](https://github.com/dsx-ai-factory/workload-map/pull/840) and [#867](https://github.com/dsx-ai-factory/workload-map/pull/867) | The latter explicitly replaced the former from a fork. The second closure reason is unknown. [#868](https://github.com/dsx-ai-factory/workload-map/pull/868/files) covers related guidance. |
| [#865](https://github.com/dsx-ai-factory/workload-map/pull/865) | No direct reason found. Do not infer rejection from closure. |

Read [#854](https://github.com/dsx-ai-factory/workload-map/issues/854) and [#887](https://github.com/dsx-ai-factory/workload-map/issues/887), including comments,
and searched all PR states by number, wrong kind, PodCliqueSet, error or label
text and the filenames. [#876](https://github.com/dsx-ai-factory/workload-map/pull/876/files) covers SDK enforcement.
[#836](https://github.com/dsx-ai-factory/workload-map/pull/836/files) overlaps [#888](https://github.com/dsx-ai-factory/workload-map/pull/888/files) in Dynamo
v1beta1. Four open PRs touched exporter `pkg/config/config.go`, including
[#877](https://github.com/dsx-ai-factory/workload-map/pull/877/files) and [#886](https://github.com/dsx-ai-factory/workload-map/pull/886/files). Check the live
diffs before selecting work. No issue was selected or claimed.

## Refresh triggers

Revisit the [lessons](learning-log.md) on policy, branch, SDK layout, toolchain,
catalog recording or CI changes. Reconfirm any cap, maintainer assignment,
proposal linkage and actual fork workflow behavior before a first contribution.
No recurring flaky job or special rerun delegation was established.
