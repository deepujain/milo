# Snapshot bootstrap report

Reviewed 2026-12-19 UTC at [main, bdabc7cb320bca092249732387627e67d3dd15bc](https://github.com/ai-dynamo/snapshot/commit/bdabc7cb320bca092249732387627e67d3dd15bc).
[ai-dynamo/snapshot](https://github.com/ai-dynamo/snapshot) is the public
GitHub upstream, a pre-1.0 Kubernetes checkpoint and restore project under
[Apache 2.0](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/LICENSE).

## Access and scope

Authenticated `gh` REST and GraphQL reads covered repository metadata,
the commit and tree, source blobs, branch rules, issues, PRs, reviews and
check contexts. The contributor account had pull access only. Forking was
enabled. No connector, login flow, mutation, Git transport or credential
change was needed. Push and publication capabilities remain untested.
The [queue](queue-policy.md) is paused at bootstrap. No upstream numeric
author limit was found.

## Observed contribution contract

- [Governance](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/GOVERNANCE.md) directs external contributors to
  forks. [CONTRIBUTING.md](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/CONTRIBUTING.md) and [AGENTS.md](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/AGENTS.md)
  require issue-first work. Use the [forms](https://github.com/ai-dynamo/snapshot/tree/bdabc7cb320bca092249732387627e67d3dd15bc/.github/ISSUE_TEMPLATE)
  and wait for maintainer approval. [Validation](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/validate-issue-references.yaml)
  accepts at least one open `approved` issue referenced in the body.
  Comments in HTML and code spans or fences are stripped. Drafts defer the
  check, bots are exempt and maintainers can waive it on a specific PR.
- [SNEPs](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/docs/design/README.md) document motivation, design,
  trade-offs and tests before substantial changes. [The PR template](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/PULL_REQUEST_TEMPLATE.md)
  includes API release notes, documentation and a sign-off checklist.
  AI assistance is permitted, disclosure optional and author review
  essential. Untested, bulk-generated or unreviewed work risks closure.
- [DCO](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/dco.yml) covers members too. No separate CLA was
  stated. The [effective main rules](https://api.github.com/repos/ai-dynamo/snapshot/rules/branches/main)
  require signatures, squash merges, thread resolution, code-owner review
  and approval after the latest push. Recheck stale approvals. The
  [owner file](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/CODEOWNERS) assigns `snapshot-codeowners`
  by default and for `/docs/design/**`, and `snapshot-docs-codeowners` for
  the rest of `/docs/`. It has no extension-wide Markdown rule despite
  the broader [maintainer description](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/MAINTAINERS.md).
- Maintainers aim to respond within a week. [Stale automation](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/stale.yaml)
  marks inactivity after 90 days and closes 30 days later unless activity
  resumes or `lifecycle/frozen` applies. Keep [conduct reports](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/CODE_OF_CONDUCT.md)
  confidential. [Security reports](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/SECURITY.md) go privately to
  NVIDIA PSIRT via its form or encrypted email. Never expose secrets.

## Architecture and ownership map

1. The [README](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/README.md) describes capture of an initialized
   workload and restoration on compatible hardware. Users submit Kubernetes
   resources or run [snapshotctl](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/operator/cmd/snapshotctl/main.go)
   with a worker manifest. [PodSnapshot](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/api/v1alpha1/podsnapshot_types.go)
   describes the request. [SnapshotJob](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/api/v1alpha1/snapshotjob_types.go)
   manages job-based capture.
2. The [manager](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/operator/cmd/manager/main.go) configures stores,
   cleanup and controllers. The [reconciler](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/operator/internal/controller/podsnapshot_reconciler.go)
   binds [content](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/api/v1alpha1/podsnapshotcontent_types.go) as
   a node work order, mirrors terminal status and coordinates deletion.
   Check [cache trimming](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/operator/internal/controller/pod_cache.go)
   before relying on cached Pod fields.
3. The [node daemon](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/cmd/agent/main.go) reads configuration,
   connects to the container runtime and starts its [controller](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/internal/controller/podsnapshotcontent.go).
   [Checkpoint](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/internal/executor/checkpoint.go) and
   [restore](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/internal/executor/restore.go) own CRIU and CUDA
   operations. PageBroker handles artifact I/O. Storage can use RWX volumes
   or S3. The [coordinator client](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/coordinator/doc.go) connects
   each group member to [hosted sessions](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/coordinator/cmd/snapshot-coordinator/main.go).
4. The [Pod helpers](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/api/podcontract/doc.go) define the shared
   interface. The [restore contract](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/docs/reference/restore-pod-contract.md)
   covers annotations, control volume, startup gating and status. Prefer a
   guide workload and capture/restore manifests for a new framework. Revisit
   controller logic only if the shared contract must change.

## Design, coding and toolchain

[Review guidance](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.ai/review-guidelines.md) calls for concrete
failure cases, ownership and cleanup analysis, and minimal changes. Follow
[naming](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/docs/development/naming.md) and [writing guidance](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/docs/development/writing-docs.md).
Use one term per capability and short active prose. The simplified English
target is a writing goal. Keep version constraints in the prerequisites.

- [go.work](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/go.work) joins four modules at Go 1.27.5. Keep the
  module, image and workflow pins aligned. The [root Makefile](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/Makefile)
  checks CRD drift before generation. [Tools](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/hack/tools.mk)
  include controller-gen, gofmt via module targets, golangci-lint,
  govulncheck and Helm. Its protoc download targets Linux x86-64. The
  [agent Makefile](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/Makefile) checks generated protobuf and
  BPF outputs. [PageBroker](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/agent/pagebroker/Makefile) uses C++20.
- [E2E](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/e2e/pyproject.toml) and [benchmarks](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/benchmarks/pyproject.toml)
  use Python 3.12+ and uv. The [dashboard](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/dashboard/package.json)
  uses npm, TypeScript, Vite, Vitest and Playwright with [Node 24](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/dashboard/.nvmrc).
  The optional [Fern preview](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/fern/README.md) requires organization
  access. See the [skill](../SKILL.md) for focused commands.

## Live validation

[CI](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/ci.yml), [CodeQL](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/codeql.yml)
and issue validation supply the six required contexts in the skill.
[CodeRabbit](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.coderabbit.yaml), DCO and additional CI appear on
[#1546](https://github.com/ai-dynamo/snapshot/pull/1546/checks). The six required contexts exclude `PR E2E`. Check the applicable suites and trust state separately.

[Mirror policy](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/copy-pr-bot.yaml) and [PR E2E](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/e2e-pr.yaml)
tie trusted runner access to a specific commit. Compare the whole change
against the merge base, including `docs/using-snapshot/**`. Verify the
attempt's operator, agent and PageBroker image digests. CPU uses a separate
operator with test hooks. [CuInterpose GPU](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/.github/workflows/cuinterpose-gpu.yaml)
has its own path filter. No standing rerun authority or known flaky job
was established.

For an authorized cluster follow the [E2E guide](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/e2e/README.md)
and [prerequisites](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/docs/get-started/prerequisites.md). CPU k3d
coverage starts with `make cpu-e2e`. GPU tests require Kubernetes 1.32+,
Linux 5.13+, cgroup v2 on restore, NVIDIA runtime, GPU Operator 26.3+,
MIG disabled, kernel driver 580+, user driver 615+ and RWX storage.
Confirm the target namespace, candidate image tag, capacity and model
availability. In direct mode run the setup module's `host-preflight`,
`snapshot-install` and `snapshot-ready` phases, then
`uv run --project e2e pytest e2e/tests -m environment -vv`.
Check source tokens in memory, files and GPU state in `test_snapshot_lifecycle.py`.
For the vLLM guide run `SNAPSHOT_E2E_FRAMEWORK=vllm uv run --project e2e pytest e2e/tests/test_frameworks.py -vv -s`
and verify restored inference via `POST /generate`. Uninstall only the
test deployment. No remote host, cost allocation or GPU access was verified.

## Merged PR patterns

The following examples targeted `main` and had no PR labels at inspection.
The issue's approval label and the PR's labels are separate. Review times
varied considerably.

| Merged UTC | Change and review evidence |
| --- | --- |
| 2026-12-17 | [#1047](https://github.com/ai-dynamo/snapshot/pull/1047) changed the restore contract alone. It documented a workload probe against the actual restore condition. Opened Nov 25, it still needed [sign-off follow-up](https://github.com/ai-dynamo/snapshot/pull/1047#issuecomment-7668280843) after approval. |
| 2026-12-16 | [#1537](https://github.com/ai-dynamo/snapshot/pull/1537) paired the operator deployment template with Helm tests and storage and installation docs. Its test section covered S3-only, PVC and mixed configurations. A collaborator approved it the day it opened. |
| 2026-12-16 | [#1546](https://github.com/ai-dynamo/snapshot/pull/1546) linked #876, added executor step and cause assertions, and updated troubleshooting and the changelog. It isolated `TestDumpCheckpointReportsMetadataErrors` before broader Go checks and received same-day approval. |
| 2026-12-16 | [#1317](https://github.com/ai-dynamo/snapshot/pull/1317) traced a multi-worker TCP failure, tested queued data and failure paths, and [addressed review-body findings](https://github.com/ai-dynamo/snapshot/pull/1317#issuecomment-7693410170). It opened Dec 2. |

## Closed-unmerged PR patterns

- On Dec 15 [#904](https://github.com/ai-dynamo/snapshot/pull/904#issuecomment-7725898044) and
  [#905](https://github.com/ai-dynamo/snapshot/pull/905#issuecomment-7725898887) were replaced by
  [#1515](https://github.com/ai-dynamo/snapshot/pull/1515) and [#1516](https://github.com/ai-dynamo/snapshot/pull/1516), both merged Dec 16.
  The original 492-commit stack exceeded what the DCO check could inspect.
  This limit affected commit enumeration. The per-author PR limit remains unknown.
- On Dec 15 [#1053 closed in favor of #1362](https://github.com/ai-dynamo/snapshot/pull/1053#issuecomment-7747815185).
  [The review](https://github.com/ai-dynamo/snapshot/pull/1053#issuecomment-7710696778) confirmed that
  [#1362](https://github.com/ai-dynamo/snapshot/pull/1362) already covered default S3 addressing during cleanup.
- [#972](https://github.com/ai-dynamo/snapshot/pull/972) closed Dec 16. The [wording discussion](https://github.com/ai-dynamo/snapshot/pull/972#discussion_r4756057776)
  establishes review activity. The reason for closure remains unknown.

## Overlap and rules for the project skill

The Dec 19 query returned 245 open PRs and 178 open issues. No PRs by the
contributor account appeared across states. In the recent sample, unassigned
[#855](https://github.com/ai-dynamo/snapshot/issues/855) already had a [claim](https://github.com/ai-dynamo/snapshot/issues/855#issuecomment-7849298288).
Searches by number, phrase and workflow path found [#1557](https://github.com/ai-dynamo/snapshot/pull/1557).
Assigned [#877](https://github.com/ai-dynamo/snapshot/issues/877) overlapped [#1555](https://github.com/ai-dynamo/snapshot/pull/1555) in agent
configuration and chart validation. No issue was selected.

The practical lessons are to search across components for equivalent work,
inspect inherited commits before review and test both the requested change
and its neighboring behavior. These are inferences from the sample. See
the [learning log](learning-log.md) for their sources.

## Environment proof and refresh triggers

On macOS arm64, `make verify-crds` passed using the pinned Makefile,
`hack/tools.mk` and CRD files read through `gh`. All seven YAML files in
`api/v1alpha1/crds` matched their copies in `charts/snapshot/crds` byte for
byte. This checks copy consistency only. Regeneration from Go types, full
Linux checks, container builds, cluster workloads and hosted CI remain
unverified.

Recheck the default branch, policies, rules, tool pins, workflow filters
and open work before a first contribution. Confirm the environment and
review requirements again when any of those change.
