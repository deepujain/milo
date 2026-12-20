# KAI-Scheduler bootstrap report

On 2026-12-19 the [public upstream](https://github.com/kai-scheduler/KAI-Scheduler)
was active on `main` at [503b9762bb334c15393febb5d8ecae8b703eb2a6](https://github.com/kai-scheduler/KAI-Scheduler/commit/503b9762bb334c15393febb5d8ecae8b703eb2a6),
under [Apache-2.0](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/LICENSE). File links below pin that snapshot. PRs, counts
and branch rules are observations from that date.

## Access and contribution policy

Authenticated `gh` read repository metadata, branch rules, the Git tree, source
archive, issues, PRs and reviews. The contributor account had READ access and
forking was enabled. The scope excluded connector use, transport probes and all
external mutations. Login renewal was unnecessary. Fork existence, push transport
and write permissions beyond the reported upstream role remain untested.

- [AGENTS.md](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/AGENTS.md) reserves assigned work. [CONTRIBUTING.md](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/CONTRIBUTING.md)
  and the [issue guide](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/contributing/ISSUES.md) require an issue for
  substantial fixes and changes to features, behavior or APIs. The [forms](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/ISSUE_TEMPLATE)
  separate bug symptoms, expected behavior and environment from enhancement rationale
  and documentation corrections. Large changes may need a design under
  [developer designs](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/designs).
- [Governance](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/GOVERNANCE.md) gives major design decisions to
  [maintainers](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/MAINTAINERS.md) and routine reviews to [approvers](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/OWNERS).
  Respect the [conduct policy](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/code_of_conduct.md). [Security reports](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/SECURITY.md)
  go through private GitHub Security Advisories. Check [supported versions](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/SUPPORT.md)
  before proposing release-line work.
- The [PR guide](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/contributing/PR.md) requires drafts and the
  [template](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/pull_request_template.md). The [title workflow](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/validate-pr-title.yaml)
  allows an optional scope from its list. The [changelog check](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/validate-changelog.yaml)
  looks for a changed fragment or an exemption label and renders the preview.
  The guide's one-fragment rule is stricter than this check.
- [CLA.md](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/CLA.md) is the Developer Certificate of Origin. [DCO Check](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/dco.yaml)
  uses an [author and sign-off comparison](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/scripts/dco_check.py#L810-L867).
  No additional CLA process, upstream cryptographic signature requirement or numeric
  per-author cap surfaced in the reviewed policy and rules.
- [Live main rules](https://api.github.com/repos/kai-scheduler/KAI-Scheduler/rules/branches/main)
  listed strict **DCO Check**, **Validate & Test** and **Run E2E Tests**, one
  required approval, stale review dismissal on push, last-push approval,
  resolved threads and a squash merge queue. [Approval Gatekeeper](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/approval-gatekeeper.yaml)
  separately counts each trusted reviewer's latest state. External PRs need
  two approvals from owners, members or collaborators. [CodeRabbit](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.coderabbit.yaml)
  has automatic review disabled.

## Architecture and ownership

The [README](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/README.md) describes Kubernetes batch scheduling for AI workloads.
The main interfaces are Helm values, Kubernetes resources and controller flags.

1. The [chart](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/deployments/kai-scheduler) installs the operator. A hook applies
   Config. The [operator](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/operator.md) reconciles Config and
   SchedulingShard through [controllers](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/operator/controller) into desired
   Deployments, Services and webhooks. Component changes usually belong in operands.
2. [Pod grouping](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/pod-grouper.md) maps pod ownership to PodGroups
   for gang scheduling. Check externally managed membership before editing the
   [grouper](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/podgrouper/podgrouper/podgrouper.go). Queues, PodGroups and
   their status persist in Kubernetes. Separate controllers reconcile them.
3. [main](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/cmd/scheduler/main.go) enters [RunApp](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/cmd/scheduler/app/server.go),
   which validates flags and wires [actions](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/actions/factory.go)
   and [plugins](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/plugins/factory.go). The [scheduling cycle](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/scheduler.go#L134-L169)
   uses the cache to open a session and execute configured actions. [Plugin hooks](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/plugin-framework.md)
   provide filtering, scoring and ordering. Registration alone leaves activation to shard config.
4. [Actions](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/action-framework.md) simulate decisions using
   [Statement](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/framework/statement.go). A failed eviction must
   roll back dependent work. The [binder](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs/developer/binder.md) watches
   persistent BindRequests and [reconciles](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/binder/controllers/bindrequest_controller.go)
   binding, retries and status asynchronously. A placement decision can precede binding.
5. The [module manifest](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/go.mod) pins `github.com/kai-scheduler/api` at
   `v0.4.0-rc1`. The root policy and tree supersede older component notes about
   an in-tree `pkg/apis` mirror. Changes to served fields require coordination
   outside this repository and an [upgrade path check](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/helmhooks/apply_crds.go).

## Toolchain and check dependencies

| Area | Evidence and practical effect |
| --- | --- |
| Go and generated output | The [Makefile](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/Makefile) and [Go rules](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/build/makefile/golang.mk) use Go 1.26.10, Docker, go fmt, go vet and golangci-lint v2.11.3. Generate RBAC and CRDs with manifests, mocks with the explicit mockgen list and headers with addlicense. Validation ends with a clean diff check. |
| Tests | [Scheduler notes](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/README.md) and [allocation tests](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/actions/allocate/allocate_test.go) show plain Go tests and reusable cluster fixtures. Check for a suite before using Ginkgo. [Controller tests](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/build/makefile/testenv.mk) use envtest 1.35.0. The benchmark workflow separately requests 1.34.0. Helm unit tests use the chart and its dependencies. |
| UI and docs | [Headlamp](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/headlamp-plugin/package.json) uses npm, TypeScript, ESLint, Prettier and Vitest through the plugin tools. The Makefile requires Node 24 or later. PR CI selects 26. Documentation is Markdown under [docs](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/docs) with examples under [examples](https://github.com/kai-scheduler/KAI-Scheduler/tree/503b9762bb334c15393febb5d8ecae8b703eb2a6/examples). No general docs build appeared in PR CI. |

The [PR workflow](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/on-pr.yaml) runs on open, reopen, synchronize
and merge-group checks. Headlamp runs independently. Markdown, `docs/**` and
`.changes/**` alone skip the Go and image lanes, but changes to the scale dashboard
run its Node tests. For code changes the selector starts three parallel jobs.

- **Validate & Test** runs `make validate` then `make test`. Main-targeting PRs
  generate a coverage report. The separate [Coverage Gate](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/coverage-gate.yaml)
  runs after successful PR CI or label changes. Negative deltas fail unless
  `skip-coverage-gate` applies. Missing reports supply no coverage evidence.
- **Build** prepares images and the Helm chart. It feeds the main buckets,
  [Mokka NUMA](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/e2e-mokka.yaml), upgrade, GitOps and an
  advisory license check. Check GitOps separately because the required aggregate
  excludes it.
- **Prepare E2E Buckets** plans packages using timing history. The main suites
  wait for the plan and build. The [aggregate](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/on-pr.yaml#L531-L608)
  checks selection, build, plan, Mokka, main buckets and upgrade, then verifies
  planned packages against reports. Inspect version-based upgrade skips.
  [CI setup](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/actions/setup-e2e-cluster/action.yaml) uses kind and simulated GPUs.
  The [local script](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/hack/run-e2e-kind.sh) excludes autoscale, scale, upgrade and
  GitOps. PR buckets also exclude nightly. Use [suite guidance](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/test/README.md)
  and verify the selected cases actually executed. The wrapper runs setup,
  Ginkgo and cleanup without fail-fast handling. A successful cluster deletion
  can mask a suite failure. Inspect each stage and the Ginkgo summary.
  [Local setup](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/hack/setup-e2e-cluster.sh)
  creates a cluster and modifies Helm repository settings. Use an isolated
  kubeconfig and Helm environment on a disposable runner.

[Performance Benchmarks](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/.github/workflows/benchmark.yaml) runs separately for
main PRs touching the scheduler, Go manifests, Makefile or benchmark workflow.
It compares the test merge to its first parent. Unusable comparisons or a
significant sec/op increase over 50% with p below 0.05 fail the job.

For a matching PodGroupController HTTP 409 during a failed-pod status update,
inspect [the reported envtest race](https://github.com/kai-scheduler/KAI-Scheduler/issues/3071) and [the proposed fix](https://github.com/kai-scheduler/KAI-Scheduler/pull/3074).
Check the failing log and revision before attributing a failure to that race.
CI retains the image cache after E2E failure for a failed-job rerun. Use that
only when authorized. No unconditional rerun rights or project-specific fork
approval shortcut were established. If a fork run awaits approval, retain
focused local proof and report the missing hosted run to the user.

## Activity and precedent

The snapshot returned 211 open PRs and 192 issues. The contributor account's
repository-scoped PR search returned no history. These are peer examples from
the ten recently updated PRs in each of the open, merged and closed-unmerged
sets. Release automation was excluded from the design lessons.

**Overlap.** [Issue #3075](https://github.com/kai-scheduler/KAI-Scheduler/issues/3075) already had [#3076](https://github.com/kai-scheduler/KAI-Scheduler/pull/3076).
Another open change [#2898](https://github.com/kai-scheduler/KAI-Scheduler/pull/2898) touched the same GPU accounting file.
[Issue #3071](https://github.com/kai-scheduler/KAI-Scheduler/issues/3071) carried newcomer labels yet already had [#3074](https://github.com/kai-scheduler/KAI-Scheduler/pull/3074).
Both issues were unassigned. Closing references and file lists exposed overlap
even where issue comments were empty.

**Merged examples.** Dates are UTC. The reported validation belongs to each PR.

| PR and merge date | Scope, evidence and review |
| --- | --- |
| [#2843](https://github.com/kai-scheduler/KAI-Scheduler/pull/2843) · Dec 15 | Described a failed eviction and double accounting, linked #2842 and paired Statement changes with two [rollback tests](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/scheduler/framework/statement_test.go#L78-L170) and a Fixed fragment. Reported reproduction on main and `make validate`. |
| [#2988](https://github.com/kai-scheduler/KAI-Scheduler/pull/2988) · Dec 15 | A separate Headlamp scaffold included registration tests, npm tooling and workflow wiring with `skip-changelog`. The PR distinguished local Node verification from missing full validation. |
| [#2825](https://github.com/kai-scheduler/KAI-Scheduler/pull/2825) · Dec 16 | Node affinity registration, tests and a shard override for E2E kept default enablement separate. [Review](https://github.com/kai-scheduler/KAI-Scheduler/pull/2825#pullrequestreview-6360109454) left broader scoring work to a follow-up. Opened Nov 30 and approved Dec 15 and 16. |
| [#2923](https://github.com/kai-scheduler/KAI-Scheduler/pull/2923) · Dec 17 | Admission and binder changes included fallback behavior, tests and docs. [Review feedback](https://github.com/kai-scheduler/KAI-Scheduler/pull/2923#issuecomment-7676467509) requested local lint, changelog and title fixes. Two approvals followed on Dec 14. |
| [#2806](https://github.com/kai-scheduler/KAI-Scheduler/pull/2806) · Dec 19 | Binder index registration, lookup changes, fixtures and race tests came together with a Performance fragment. The author explained stale-cache behavior and reported envtest and `make validate`. Opened Nov 27. |

**Closed without merge.** Classification follows explicit evidence.

| PR | Evidence |
| --- | --- |
| [#3014](https://github.com/kai-scheduler/KAI-Scheduler/pull/3014#issuecomment-7765608014) | Duplicate of [#2825](https://github.com/kai-scheduler/KAI-Scheduler/pull/2825). The collaborator preferred the original linked to the issue. |
| [#2814](https://github.com/kai-scheduler/KAI-Scheduler/pull/2814#issuecomment-7671147839) | Superseded by [#2952](https://github.com/kai-scheduler/KAI-Scheduler/pull/2952) and its regression coverage on main. |
| [#2550](https://github.com/kai-scheduler/KAI-Scheduler/pull/2550#issuecomment-7808812259) | A collaborator pointed to [#3057](https://github.com/kai-scheduler/KAI-Scheduler/pull/3057) to retain the optimization for jobs with claims. |
| [#2637](https://github.com/kai-scheduler/KAI-Scheduler/pull/2637#issuecomment-7546997912) | A member carried the commit into [#2931](https://github.com/kai-scheduler/KAI-Scheduler/pull/2931) after a follow-up went unanswered. |
| [#2105](https://github.com/kai-scheduler/KAI-Scheduler/pull/2105#issuecomment-7517290673) | Closed for inactivity. A [sign-off request](https://github.com/kai-scheduler/KAI-Scheduler/pull/2105#issuecomment-5571915272) remained important despite two approvals. |
| [#2922](https://github.com/kai-scheduler/KAI-Scheduler/pull/2922) | No direct closure reason in the sampled discussion. Cause unknown. |

## Inferences and refresh triggers

Keep behavioral changes close to their owner, prove failure and recovery, and
check current main and competing designs again before investing in a revision.
The [learning log](learning-log.md) records the evidence behind those choices.
Review times varied. The sample establishes no expected turnaround.

## Local verification and limits

With downloads disabled, Go 1.27.5 parsed the snapshot via `go mod edit -json`
and confirmed the Go 1.26.10 directive and API dependency. `gofmt -l` listed
no differences for the allocation, [binder race](https://github.com/kai-scheduler/KAI-Scheduler/blob/503b9762bb334c15393febb5d8ecae8b703eb2a6/pkg/binder/controllers/integration_tests/reservation_race_test.go)
and Statement test files cited above. These checks cover manifest parsing and
formatting only. No upstream build, Go suite, Headlamp, cluster, benchmark or
hosted CI ran during bootstrap.

Verify affected commands on the first authorized contribution. Refresh when
branch rules, contribution guides, API ownership, workflows or review patterns
change. Recheck queue limits and assignments before selecting work.
