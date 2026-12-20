# Grove bootstrap report

Snapshot 2026-12-19 UTC · [ai-dynamo/grove](https://github.com/ai-dynamo/grove) · [main at 4c7fd13a2541ae4bee4337386f67b735fa5b9e2c](https://github.com/ai-dynamo/grove/tree/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c) · [Apache-2.0](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/LICENSE)

## Access and scope

GitHub identified a public, active upstream with forking enabled. Authenticated
`gh` read metadata, the pinned tree and source archive, active rules, issues,
PRs, reviews and workflow jobs. The contributor account had pull access only.
No connector, device login, credential change, mutation or transport probe
was needed or authorized. Fork availability and push access remain untested.
This was a local bootstrap with [contributions paused](queue-policy.md).

## Observed contribution contract

- The [guide](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/CONTRIBUTING.md) requires a real-name DCO 1.1
  sign-off on **every commit**. The [DCO app setting](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/dco.yml)
  exempts members from the app check. Follow the written sign-off rule.
  The [development guide](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/docs/quickstart/development-environment.md)
  uses a fork as `origin` and Grove as `upstream`. No separate CLA, mandatory
  verified-signature rule, numerical PR limit or `AGENTS.md` was found.
- [Issue forms](https://github.com/ai-dynamo/grove/tree/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/ISSUE_TEMPLATE) cover bugs, enhancements,
  new documentation and corrections. Blank issues are enabled. Use the
  [conduct policy](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/code-of-conduct.md) for community matters
  and the private NVIDIA PSIRT route in [SECURITY.md](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/SECURITY.md)
  for vulnerabilities. Keep any proposed contact in the run report.
- The [PR template](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/PULL_REQUEST_TEMPLATE.md) asks
  for kind, purpose, issue, reviewer notes, API release note and docs.
  [Issue validation](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/validate-issue-references.yaml)
  extracts `#` followed by digits in the body on open, sync, reopen or edit.
  Reference a real open Grove issue, including on a draft. A bare URL
  lacks that syntax. The template exempts flakes from closing keywords.
  [Stale automation](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/stale.yaml) marks
  eligible issues after 90 inactive days and closes them after 30 more.
  Recheck before publication. No approval label requirement was found.
- Consult [MAINTAINERS](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/MAINTAINERS.md), [OWNERS](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/OWNERS)
  and the matching [CODEOWNERS](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/CODEOWNERS) rule.
  Both API directories, proposals and CODEOWNERS itself have narrower
  owner lists. A [GREP](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/docs/proposals/README.md) needs a
  tracking issue, its number in the directory name, the proposal template
  and a generated table of contents. The guide defines how to file one
  without mandating a GREP for every fix.

## Architecture and ownership map

1. The [chart](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/charts/templates/deployment.yaml)
   runs the [CRD installer](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/cmd/install-crds/main.go)
   before the manager. [CLI options](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/cmd/cli/cli.go)
   decode and validate `--config` or print `--version`. Startup in
   [main.go](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/cmd/main.go) uses a direct client before
   caches start, synchronizes topology and gates controller registration
   on webhook certificates, webhook startup and PodGang migration setup.
2. The [resource model](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/README.md#how-it-works) starts with a
   [PodCliqueSet](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/api/core/v1beta1/podcliqueset.go).
   Kubernetes persists spec and status. [Storage moved to v1beta1](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/docs/installation.md#upgrade-notes).
   Check [conversion and admission](https://github.com/ai-dynamo/grove/tree/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/internal/webhook)
   when updating older objects. The [component registry](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/internal/controller/podcliqueset/components/registry.go)
   separates revision history and shared resources from replica-scoped
   cliques, scaling groups, services, autoscalers and gangs.
   [ControllerRevisions](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/internal/controller/podcliqueset/components/controllerrevision/controllerrevision.go)
   retain template history. The [init container](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/initc/cmd/main.go)
   waits for parent cliques to be ready.
3. [PodGang](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/scheduler/api/core/v1alpha1/podgang.go) is the
   scheduler-facing resource. The [operator registry](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/internal/scheduler/registry/registry.go)
   selects kube, KAI, Kueue, Volcano or LPX. The [backend contract](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/internal/scheduler/types.go)
   owns validation, Pod preparation and synchronization to scheduler resources.
   Keep backend-specific changes behind that interface.

## Design, coding and toolchain

- Six Go 1.26.11 modules cover the [operator](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/go.mod),
  [operator API](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/api/go.mod) and [client](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/client/go.mod),
  [scheduler API](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/scheduler/api/go.mod) and [client](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/scheduler/client/go.mod),
  and [CLI plugin](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/cli-plugin/go.mod). The plugin has no Go
  packages in this tree. The [root Makefile](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/Makefile) checks
  for packages there and delegates the operator's race tests and envtest
  setup to the [operator Makefile](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/Makefile).
  Go compilation and lint cover type errors. No separate typecheck gate appeared.
- [Tool pins](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/hack/tools.mk) include golangci-lint v2.15.0,
  goimports-reviser v3.10.0 and crd-ref-docs v0.2.0. Follow
  [format.sh](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/hack/format.sh) for import order and the
  [lint rules](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.golangci.yaml) for logging, early returns,
  unused parameters and exported declarations. The [CLI tests](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/cmd/cli/cli_test.go)
  show table-driven coverage beside the implementation.
- The [operator generator](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/api/hack/generate.sh)
  emits multiversion CRDs in `operator/api/core/crds` and adds PCS conversion.
  The [scheduler generator](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/scheduler/api/hack/generate.sh)
  writes `scheduler/api/core/v1alpha1/crds`. Both generate helpers and clients.
  Rebuild [Markdown API docs](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/hack/generate-api-docs.sh).
  Keep [chart values](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/charts/values.yaml) consistent
  with [E2E Helm inputs](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/e2e/setup/grove.go).
  [User-guide style](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.agents/skills/grove-user-guide/style-reference.md)
  favors active voice, exact kind names and usable YAML.
- `make install-hooks` sets `core.hooksPath`. The tree contains
  [pre-commit.sh](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.githooks/pre-commit.sh) and
  [pre-push.sh](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.githooks/pre-push.sh). Git normally looks for
  unsuffixed names. Verify invocation and run the documented checks explicitly.
  Pre-commit compares the tracked diff and untracked filenames around
  `make validate`. CI adds the clean-tree test. See [validation](../SKILL.md#validation).

## Branch and workflow gates

The [active main rules](https://api.github.com/repos/ai-dynamo/grove/rules/branches/main)
overlap. Together they require an up-to-date branch, one approving review
with code ownership, resolved threads, fresh approval after changes, linear
history and squash merging. Unattributed changes require extra approval.
The strict check list names the literal
`E2E - ${{ matrix.test_name }}` plus `E2E - ` followed by each of
`Topology_Aware_Scheduling`, `auto_mnnvl`, `cert_management`,
`gang_scheduling`, `rolling_updates` and `startup_ordering`. Read the
rules again for the actual base. The workflow runs more jobs than this list.

[Build, Check and Test](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/build-check-test.yaml)
runs `test`, `build` and `check` in parallel. [copy-pr-bot](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/copy-pr-bot.yaml)
can [hold a fork](https://github.com/ai-dynamo/grove/pull/1101#issuecomment-7848416371)
for a trusted vetter. [#1085](https://github.com/ai-dynamo/grove/pull/1085#issuecomment-7767184504)
shows SHA-specific `/ok to test`. Verify the push event, branch
`pull-request/<number>` and SHA before counting self-hosted results.
The `changes` filter compares against `main`. Any change under `operator/`
or `.github/` selects the 21-job matrix after the three CI jobs.
The Kubernetes 1.34 compatibility smoke suite follows E2E.
Other paths produce same-named passing skip jobs. The
[learning log](learning-log.md) links both outcomes. A skipped CodeRabbit
check appeared on #1085. No required automated review was identified.

[Scale tests](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/scale-test-ci.yaml) run by
schedule or dispatch. [Artifact publication](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/push-artifacts.yaml)
runs on main or by workflow call, including [release](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/workflows/release.yaml).
No recurring flaky signature was established. A [reported downgrade conflict](https://github.com/ai-dynamo/grove/pull/1076#issuecomment-7674925271)
alone cannot establish one. For an authorized rerun, diagnose the first
failed job in its own logs and follow the [check-cycle procedure](../../../references/check-cycle.md).
A missing trusted push needs vetting. A rerun cannot grant trust.

## Live validation

- For a local smoke test follow the [kind quickstart](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/docs/quickstart/development-environment.md).
  In `operator/` use `make kind-up`, point `KUBECONFIG` at that cluster's
  `hack/kind/kubeconfig` and run `make deploy`. Verify the operator, apply
  `samples/simple/simple1.yaml` only to that disposable cluster and check
  `kubectl get pcs,pclq,pcsg,pg,pod -o wide` for the expected nine Pods.
  Clean up the run's cluster with `make kind-down`.
- The [CI setup](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/.github/actions/e2e-setup/action.yaml) uses
  Docker, k3d, Skaffold, Helm and uv with [Python 3.12+](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/pyproject.toml).
  Run `uv sync --locked` from `operator/` in a prepared environment.
  The gang scheduling lane uses
  `make run-e2e-full TEST_PATTERN='^Test_GS' E2E_CREATE_FLAGS='--dind-memory-mode'`.
  Confirm the [test cluster](https://github.com/ai-dynamo/grove/blob/4c7fd13a2541ae4bee4337386f67b735fa5b9e2c/operator/e2e/architecture.md)
  belongs to this run. The target manages setup and teardown. Check cleanup
  on failure and retain redacted diagnostics. Startup ordering, MNNVL,
  Kueue and upgrades use dedicated targets in the matrix. CI supplies a
  GitHub token to version upgrade and downgrade only in the test step.
  A local run is supplementary evidence while trusted execution is outstanding.

## Merged PR patterns

| PR and merge date in 2026 | Scope and review evidence |
| --- | --- |
| [#1041](https://github.com/ai-dynamo/grove/pull/1041) · Dec 7 | Service and HPA sync tests plus envtest isolated repeated writes. [Review](https://github.com/ai-dynamo/grove/pull/1041#issuecomment-7477475611) checked the regression with changes reverted. |
| [#1076](https://github.com/ai-dynamo/grove/pull/1076) · Dec 14 | PCS admission code and tests. [Review](https://github.com/ai-dynamo/grove/pull/1076#issuecomment-7668109100) raised delete-and-reapply risk. The release note covers existing and recreated objects. The author ran `go test ./internal/webhook/admission/pcs/... ./internal/controller/podcliqueset/components/hpa/` in `operator/`. |
| [#1079](https://github.com/ai-dynamo/grove/pull/1079) · Dec 15 | One proposal file for #1074. [Review](https://github.com/ai-dynamo/grove/pull/1079#discussion_r4904366047) asked which state actually needs a shard. Follow-up implementation stayed separate. |
| [#1085](https://github.com/ai-dynamo/grove/pull/1085) · Dec 16 | Revision history touched APIs, generated files, controllers, tests and RBAC. [Review](https://github.com/ai-dynamo/grove/pull/1085#discussion_r4941958577) challenged whether pruning should block reconciliation. [Compatibility ran](https://github.com/ai-dynamo/grove/actions/runs/49773771852/job/153362958266). |

These four PRs used template sections, kind directives and issue references.
They had no PR labels at inspection. Approval came within a day on #1085
and after several days on #1076. This sample establishes no turnaround guarantee.

## Closed-unmerged PR patterns

- [#1028](https://github.com/ai-dynamo/grove/pull/1028#issuecomment-7314076939) closed Dec 1
  after review established the panic required a fixture without CRD defaults.
- [#881](https://github.com/ai-dynamo/grove/pull/881) closed Dec 3. The [replacement discussion](https://github.com/ai-dynamo/grove/pull/1039#issuecomment-7386009917)
  confirms its commits were included in [#1039](https://github.com/ai-dynamo/grove/pull/1039),
  merged Dec 4 with cluster-tested Kueue guidance.
- [#1077](https://github.com/ai-dynamo/grove/pull/1077) closed Dec 9. Its HPA naming approach
  overlapped #1076, but the closure reason is unknown. [#1078](https://github.com/ai-dynamo/grove/pull/1078)
  closed Dec 11 without an explanation in the sampled discussion.
  The bot's trust notice does not establish why either PR closed.

## Overlap and rules for the project skill

The open-state query returned 76 PRs and 97 issues. The contributor account's
all-state PR search returned none. These are observations at bootstrap.
[Issue #1099](https://github.com/ai-dynamo/grove/issues/1099) was unassigned and had no comments or
closing PR in the response. Searching for its number located [#1101](https://github.com/ai-dynamo/grove/pull/1101)
and its change to `operator/internal/scheduler/kai/backend_test.go`.
Searches for PodGroup registration, `no kind is registered` and the KAI
path returned other work. Inspect actual files and non-closing references.
[PR #1095](https://github.com/ai-dynamo/grove/pull/1095) touches rolling-update and admission helpers.
[PR #1082](https://github.com/ai-dynamo/grove/pull/1082) implements the shard design from #1079.
Check those areas for conflicts. No issue was selected.

**Inference for future work.** The difference between #1028 and #1041 makes
server-side reproduction decisive for defaulting claims. The two guides
show why a closed PR can still represent delivered work. Apply these
lessons alongside the current policy in the [project skill](../SKILL.md).

## Environment proof and refresh triggers

A local `helm template grove operator/charts --namespace grove-bootstrap --show-only templates/deployment.yaml`
render from the pinned source produced a `grove-operator` Deployment in the
specified namespace with the CRD installer and the operator's `--config`
argument. No cluster was contacted. Go tests, generation, hook execution,
image builds, live E2E and publication were outside this local adapter run.
Verify those commands and runner access on the first authorized contribution.
Refresh this profile on base, ownership, policy, workflow, API, toolchain or
repeated review changes.
