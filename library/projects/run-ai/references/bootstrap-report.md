# Run:ai bootstrap report

Snapshot taken 2026-12-19 UTC on [main at 9a44b671fa529bae6f1125d284ac08c425ee41bd](https://github.com/dsx-ai-factory/run-ai/commit/9a44b671fa529bae6f1125d284ac08c425ee41bd).
The [canonical repository](https://github.com/dsx-ai-factory/run-ai) is public, active, licensed under
[Apache-2.0](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/LICENSE) and identified by GitHub as an upstream repository.

## Access and scope

Authenticated `gh` REST and GraphQL reads returned repository metadata, the
complete recursive tree, source blobs, issue discussions, PR files, reviews and
check summaries. The contributor account had pull access only. The bootstrap
used no Git transport, connector, device login or mutation probes. Fork write
access, signing setup and push transport remain unverified.

The repository reported 240 open PRs and 282 open issues. A repository-scoped
author search across all states returned no PRs by the contributor account.
These are dated observations. The [queue policy](queue-policy.md) defers to the
current registry. No numeric per-author limit appeared in the contribution
guide, agent guidance or PR template. The tree had no `.github/pr-limits.json`.

## Observed contribution contract

- [Contributing](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/CONTRIBUTING.md) describes the fork workflow, claiming
  available work, discussing new features, tests, AI accountability and DCO.
  Each external commit needs a matching author sign-off. No separate CLA,
  cryptographic signature mandate or Conventional Commits requirement was
  found in the guide. Check live rules before any authorized contribution.
- [Issue forms](https://github.com/dsx-ai-factory/run-ai/tree/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/ISSUE_TEMPLATE) request versions, reproduction
  and expected versus actual results for bugs, use case and solution for
  features, and a page URL and defect for documentation. Use Discussions for
  usage questions. See the [conduct policy](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/CODE_OF_CONDUCT.md) and
  [security policy](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/SECURITY.md). Vulnerabilities go privately to NVIDIA
  PSIRT outside GitHub.
- The [PR template](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/pull_request_template.md) mentions
  `Relates to`, but the [validator](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/validate-issue-references.yaml#L232-L295)
  reads Development links and rejects zero or multiple issues, a closed issue
  or one lacking `issue/approved`. Drafts skip validation and readiness
  triggers it again. Check the actual link.
- [Support](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/SUPPORT.md) names `release-3.0`. The guide favors `main`
  and maintainer-managed backports. Seeing other release branches in PRs
  does not establish community support for them.
- [Governance](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/GOVERNANCE.md), [maintainer responsibilities](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/MAINTAINERS.md)
  and [CODEOWNERS](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/CODEOWNERS) distinguish maintainer authority from
  approval of changes to specific paths. The guide lists at least one
  approval and a green `Validate Successful Run` for merge.

## Architecture and ownership map

The [repository map](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/README.md) and [architecture guide](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/docs/developer/architecture.md)
describe a loop from requested workload to observed cluster state.

1. The Vue frontend, [CLI](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/runai-cli/main.go) and
   [MCP server](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-mcp-server/cmd/runai-mcp/main.go)
   expose control-plane operations over REST. The
   [installer CLI](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-installer/installer/cmd/main.go) owns deployment.
2. Control-plane services authenticate requests, apply policy and persist
   desired state. For example, the [assets entry point](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/assets-service/cmd/main.go)
   initializes configuration, database and service clients. The
   [service guide](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/assets-service/README.md) locates its PostgreSQL
   schema migrations and OpenAPI source. Check tenant and permission scoping
   in each data access path. Shared Go code lives under `runai-common-packages/`
   and `runai-application-packages/`, with generated clients under `runai-clients/`.
3. [Composer v2](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/workloads-and-policies/composer/AGENTS.md) validates
   workloads and builds Kubernetes resources. The [agent](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-cluster/cluster/agent/cmd/main.go)
   pulls desired state. Admission and scheduling apply cluster policy.
   [Anyworkload-controller](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-cluster/cluster/anyworkload-controller/cmd/main.go) registers
   configuration and lifecycle plugins. Karta mappings describe new workload
   kinds. [Cluster-sync](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-cluster/cluster/cluster-sync/cmd/main.go) connects Kubernetes
   watches to a backend client for status and inventory updates.
4. Chart changes belong to `control-plane/control-plane-chart` or
   `runai-cluster/cluster/runai-chart` according to deployment scope.
   [Agent guidance](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/AGENTS.md) and the [docs guide](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/docs/AGENTS.md)
   reserve CLI reference pages and the bundled OpenAPI specs for generators.
   The [CLI Makefile](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/runai-cli/Makefile#L101-L104)
   builds `cmd/docgen` to regenerate the CLI module's own Markdown.
   Flag documentation impact and obtain explicit scope before editing docs.

## Design, coding and testing conventions

Use service-specific guidance alongside [AGENTS.md](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/AGENTS.md).
Preserve error causes, SPDX headers and named tests. Controller and webhook
packages use Ginkgo/Gomega. Prefer `net.JoinHostPort` and `net.SplitHostPort`,
normalize existing brackets and cover both address families. One practical
inference from [the composer parser](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/workloads-and-policies/composer/cmdline.go)
and [cluster enforcer](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/runai-cluster/cluster/workload-controller/pkg/shared/enforcer/cmdline.go)
is to look for equivalent validation on both sides before changing semantics.

## Technology and toolchain map

| Surface | Evidence and implications |
| --- | --- |
| Go services | The [assets module](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/assets-service/go.mod) declares Go 1.27.3. Its [Makefile](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/assets-service/Makefile) wires Ginkgo, OpenAPI Generator v7.12.0 and mock validation. [Shared Go targets](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/build/makefile/golang.mk) use containers and golangci-lint v2.16.0. Read each module's version even though PR-fast sets up Go 1.26.x on the host. |
| Frontend and E2E | [Frontend scripts](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/control-plane/frontend/package.json) use npm, Vue, TypeScript, Vite and Vitest. The lint script can rewrite files. [E2E public checks](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/e2e-checks.yaml) use Node 22 and only run lint, type-check and offline tests on relevant changes. |
| Python, JS, charts and workflows | [PR checks](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/pr-checks.yaml) select changed projects, run govulncheck, Ruff, ESLint, dependency audits and Helm 3.16.2 checks. See the [Ruff pin](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/requirements/ruff.txt) and [actionlint 1.7.12](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/actionlint.yaml). |
| Documentation | [Fern CI](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/fern-docs-ci.yaml) materializes older releases, verifies navigation and runs `fern check` using the [pinned CLI](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/fern/fern.config.json) (5.168.0). Preview alone provides no validation. |
| Local runtime | [Setup](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/SETUP.md) describes `./local-dev.sh`, Docker or Podman, Kind and simulated GPUs. Setup can change host networking and needs substantial disk space. Use only in an authorized environment. |

## Check cycle and verification limits

[PR-fast](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/pr-fast.yaml) gates fork jobs on the fork guard. The
[DCO check](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/dco.yaml), language checks, actionlint and
[Grype scan](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/vuln-scan-images.yaml) run alongside discovery.
Discovery walks up to `artifact-metadata.json`. A shared `force_build_all`
change can select every buildable service. The resulting matrix runs service
targets and Docker validation without publishing. [TruffleHog](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/secret-scan.yaml)
and issue validation have separate triggers. [CodeRabbit](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.coderabbit.yaml)
inherits organization settings. No independent mandatory bot approval or
recurrent flaky job was established.

For a fork, [comment dispatch](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/dispatch-on-comment.yaml) checks write or
admin permission and rejects stale SHA prefixes. The [PR trigger](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/workflows/pr-trigger.yaml)
forwards the head as the status target and the merge SHA, when available,
as the build pin to a private build and E2E pipeline. Check its
commit status on each new head. If private logs are inaccessible, record any
`pipeline/build-failed`, `pipeline/e2e-failed` or `pipeline/jira-failed` label
as a clue and identify the maintainer who can inspect the failure or authorize
a retest. No public local command reproduces that lane. The public checks
provide partial evidence only.

The [root Makefile](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/Makefile) delegates `make validate` to the
[CODEOWNERS syntax checker](https://github.com/dsx-ai-factory/run-ai/blob/9a44b671fa529bae6f1125d284ac08c425ee41bd/.github/scripts/validate-codeowners.py).
During bootstrap, `make validate` passed against the Makefile, checker and
CODEOWNERS retrieved at the snapshot commit. This verifies owner syntax only.
Root build, test and lint only print `NA`. The [service checks](../SKILL.md)
come from source inspection. This local bootstrap used selected files, with
no service checkout, cluster, private runner or hosted PR.

## Current overlap

[Issue #7561](https://github.com/dsx-ai-factory/run-ai/issues/7561) carried `issue/approved`. Its discussion
contains [the claim](https://github.com/dsx-ai-factory/run-ai/issues/7561#issuecomment-7781092526)
and [an explicit PR link](https://github.com/dsx-ai-factory/run-ai/issues/7561#issuecomment-7830088254).
Searching by number, `LLMInferenceService`, `workload type not found for GVK`
and `pod_ownership_live_mappings_test.go` found [#8387](https://github.com/dsx-ai-factory/run-ai/pull/8387),
which already touches workload-manager tests and mappings.
[Issue #7545](https://github.com/dsx-ai-factory/run-ai/issues/7545) also had a claim request and an open
[distributed inference PR](https://github.com/dsx-ai-factory/run-ai/pull/8388). These examples illustrate overlap.
No issue was selected or claimed.

## Merged PR patterns

The latest merges were dominated by dependency updates. A second search
excluding `renovate` supplied these examples, all merged on 2026-12-17 with
`pipeline/passed`. The first two came from forks.

| PR and time open | Scope, evidence and review |
| --- | --- |
| [#7226](https://github.com/dsx-ai-factory/run-ai/pull/7226), Dec 9–17 | Prometheus rules and a versioned fixture. The description linked the issue and explained mixed exporter versions, promtool coverage and the missing cluster run. A [unit conversion correction](https://github.com/dsx-ai-factory/run-ai/pull/7226#discussion_r4941974737) changed the rule and fixture. A [later CI request](https://github.com/dsx-ai-factory/run-ai/pull/7226#issuecomment-7801053995) named the revised SHA. |
| [#6492](https://github.com/dsx-ai-factory/run-ai/pull/6492), Dec 2–17 | Frontend nginx startup and Go entrypoint tests, labeled `type/fix`. The PR linked the IPv6 issue, described fallback behavior and cited `make test-entrypoint` and Go checks. [CI authorization](https://github.com/dsx-ai-factory/run-ai/pull/6492#issuecomment-7763618803) and approvals preceded merge. |
| [#8030](https://github.com/dsx-ai-factory/run-ai/pull/8030), Dec 16–17 | A compatibility note and focused `go test ./composer` and `go test ./pkg/shared/enforcer` results covered two modules. [Review](https://github.com/dsx-ai-factory/run-ai/pull/8030#discussion_r4946634562) prompted [a regression case](https://github.com/dsx-ai-factory/run-ai/pull/8030#discussion_r4946977803) for newly invalid input. |
| [#8222](https://github.com/dsx-ai-factory/run-ai/pull/8222), Dec 17 | Two workload documentation pages, a linked issue, checklist and [Fern preview](https://github.com/dsx-ai-factory/run-ai/pull/8222#issuecomment-7810206809). [Review](https://github.com/dsx-ai-factory/run-ai/pull/8222#discussion_r4965665561) raised framework-specific limits. |

## Closed-unmerged PR patterns

- The [#8036 closing comment](https://github.com/dsx-ai-factory/run-ai/pull/8036#issuecomment-7807077892) and
  [#8041 closing comment](https://github.com/dsx-ai-factory/run-ai/pull/8041#issuecomment-7807082041) explicitly name
  same-repository replacements [#8218](https://github.com/dsx-ai-factory/run-ai/pull/8218) on `main` and
  [#8219](https://github.com/dsx-ai-factory/run-ai/pull/8219) on `release-3.0`. Both replacements were open at the
  snapshot. Both original forks had approval.
- [#8027](https://github.com/dsx-ai-factory/run-ai/pull/8027#issuecomment-7801543215) had `pipeline/passed` and
  was superseded by a cherry-pick of the merged installer fix in [#8210](https://github.com/dsx-ai-factory/run-ai/pull/8210).
- The author of [#5996](https://github.com/dsx-ai-factory/run-ai/pull/5996#issuecomment-7781918058) withdrew the
  backport after reporting that the project had taken over the underlying fix.
- [#8220](https://github.com/dsx-ai-factory/run-ai/pull/8220) had `pipeline/passed`. The sampled comments and reviews
  gave no closure reason. Classification remains unknown.

## Rules for the project skill and refresh triggers

Follow issue claims and replacement branches before investing in implementation.
Keep compatibility evidence close to each affected component. Verify the
current commit's private pipeline status independently of labels and reviews.
The sample establishes neither a review deadline nor a rule against forks.

Refresh on a default or supported branch change, new contributor restrictions
or caps, changes to service tooling, generated paths, CI dispatch or review
policy. Recheck the actual fork, service commands, environment, active branch
rules and required statuses during the first authorized contribution.
