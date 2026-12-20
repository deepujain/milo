---
name: workload-map
description: Screen Workload Map issues, trace Karta definitions through SDK consumers, and verify fork PRs against the main branch rules.
---

# Workload Map contribution skill

Canonical repository: https://github.com/dsx-ai-factory/workload-map
Target branch: `main`
Milo E2E checks: Exporter E2E, Operator E2E

Use the [command contract](../../references/commands.md), [queue policy](references/queue-policy.md)
and [contribution protocol](../../references/contribution-quality.md). Bootstrap
enables discovery only. Read the [source map and evidence](references/bootstrap-report.md)
and [lessons from PRs](references/learning-log.md). Refresh `AGENTS.md`,
`CONTRIBUTING.md`, the relevant templates, workflows and branch rules with
authenticated `gh` before acting. Use the current registry to decide eligibility.

## Issue selection

- **Wait for maintainer assignment.** Look for `triage/accepted` and confirm
  the agreed scope. Defer `triage/agenda`. The contributor account must be
  assigned before starting work. Report missing assignment or discussion
  in the run report. Never send AI-generated community replies.
- **Check for overlapping work.** Read the issue, comments, claims, timeline
  and linked PRs. Search all PR states by number, title fragment, error text
  and affected paths. Compare changed files and follow replacements. A closed
  PR may still have an active successor.
- **Discuss major changes before a PR.** Follow `docs/keps/README.md` for CRD
  schema or expression changes, new public packages, breaking contracts and
  cross-component design decisions. Its proposal-only instructions keep the
  issue open, while the issue gate requires a closing keyword. Get maintainer
  clarification before publishing a proposal. Never close an implementation
  issue just to satisfy the gate.
- **Keep vulnerabilities private.** Follow `SECURITY.md` for NVIDIA PSIRT.
  Avoid public issues and GitHub advisories. Keep private links, credentials,
  cluster identities and customer data out of patches and evidence.

## Where to change behavior

- Workload Map is the project. `Karta` remains the cluster-scoped definition.
  The SDK in `karta/sdk/pkg` pairs a definition and workload in
  `resource.ComponentFactory`. Follow jq accessors into `tree.Build` for
  normalized instances and status. Put shared validation where all callers
  encounter it. Test direct SDK calls and affected consumers.
- Edit types in `karta/sdk/pkg/api/runai/v1alpha1`. Run
  `make lib-generate lib-manifests` and inspect generated changes. Never edit
  `charts/karta/crds` by hand. Check admission and reconciliation in
  `operator/pkg`, including labels, conditions and Helm configuration.
- Trace terminal behavior through `cli/cmd` and its file and cluster inputs.
  Check browser behavior across `karta-wasm` bindings and `headlamp-plugin/src`.
  For exporter changes follow `dsx-workload-exporter/pkg` from discovery and
  configuration to the store, metrics and shutdown. Preserve TLS and RBAC.
- Use same-package `*_test.go` files, context first and `%w` for wrapped errors.
  Fix lint causes. Keep tracker IDs out of code and comments. Follow `AGENTS.md`
  for Apache-2.0 SPDX and copyright headers, ASCII Markdown and license rules.
  Read `docs/AGENTS.md` before docs work. Published pages need `fern/docs.yml`.

## Catalog changes

Register builders in `karta/sdk/pkg/catalog/catalog.go`. Generate `docs/catalog`
with `make generate-samples` and update the README table for operator-backed
kinds. Pair the builder with `test/e2e/flows`, its manifests and live fixtures
under `test/e2e/recorded_data`. Check mutually exclusive state matches, exercise
suspend from Running where supported and document unreachable states.

Follow `hack/e2e/README.md`. For a new external operator include the version pin,
install, verification, smoke test, executable update checker and offline tests.
Run `make test-e2e-updates`. In an isolated Docker/Kind environment, use
`make e2e-up CLUSTER_NAME="$cluster" WORKLOADS="$operator"` then
`make record-e2e CLUSTER_NAME="$cluster" WORKLOADS="$kind"` with the flow
label and same named cluster. Use `WORKLOADS=none` for builtin setup.
Re-record all flows affected by status rules. Tear down with
`make e2e-down CLUSTER_NAME="$cluster"`. Run `make test-replay verify-recordings`
and check `GOWORK=off go vet ./...` and `gofmt -l .` in `test/e2e`.

## Validation and CI

Use the root Makefile. Go 1.27.5 modules use `GOWORK=off` and relative SDK
replacements. The root module is a deprecation stub. Keep `replace` and
`exclude` out of the published SDK. Run bounded, focused checks first and
record any unavailable gate. Use a suitable authorized host for broad checks.

| Boundary | Checks |
| --- | --- |
| Go | From `karta/sdk` run `go test ./pkg/tree` for tree changes. From the root select `make test-cli`, `make test-operator-unit`, `make test-exporter-unit` or `make test-pr-issue-gate` as applicable. |
| Presubmit | Run `make check` before pushing. It includes generation drift, replay and envtest with Helm. Inspect untracked output and check a clean candidate. CI supplies `VERSION=0.0.0-main-<short-sha>`. |
| Separate CI steps | Run `make goreleaser-check`, `make helm-lint helm-validate image-lock-verify image-lock-test lint-shell` and `make test-exporter-dashboard-queries` when selected. CI installs Helm 4.3.3. |
| Browser | `make headlamp-plugin-build` uses WASM, npm ci, lint, tsc, tests and build with Node 26 in CI. Exercise tagged JS/WASM bindings separately when changed. |
| Docs and automation | Run `fern check` inside `fern` for docs configuration. Renovate paths select Go sync tests, strict config validation and `node --test hack/renovate/policy.test.mjs`. |

## Commits and PRs

Start from fresh upstream `main` on a fork branch. Verify the fork belongs to
the contributor account. Avoid `RUN-` followed by digits in branch names.
Use Conventional Commits with existing scopes. Every commit needs a real-name
DCO 1.1 sign-off and a verified GPG or SSH signature (`git commit -s -S`).
Preserve human attribution. No AI co-author trailers. Check the correct base
with `make commit-attribution-check COMMIT_BASE=upstream/main COMMIT_HEAD=HEAD`
when `upstream` names the canonical remote. Only rewrite or force-push on
explicit request, with a lease and verified remote head.

Use `.github/PULL_REQUEST_TEMPLATE.md`. Include a closing reference such as
`Fixes #123` to an open issue in this repository assigned to the PR author,
even for docs. Complete the checklist truthfully. Explain compatibility,
workflow or package moves and new dependencies. Run `make generate-licenses`
for Go additions. Give npm version and bundle impact for plugin additions.

## Readiness order

Use these rows before the [shared readiness rows](../../references/sweep-output-contract.md).

1. **Issue and attribution.** Verify assignment, the closing link, PR state,
   each commit's Verified badge and `dco`. A successful issue gate can mean
   it closed the PR. Recheck the timeline after edits.
2. **CI and plugin.** Inspect `CI` and `Headlamp Plugin Build` independently.
   The former and `dco` are the two required status contexts on `main`.
3. **E2E.** Inspect steps in `Exporter E2E` for path selection. Reproduce with
   `make exporter-e2e-up`, `make test-exporter-e2e` and `make exporter-e2e-down`.
   Operator E2E runs on pushes only. Match `KARTA_WEBHOOK_MODE` across
   `make e2e-up WORKLOADS=none` and `make test-operator-e2e` for `auto`,
   `cert-manager` and `disabled` in isolated clusters. Tear down each cluster.
4. **Conditional workflows.** Check Fern and Renovate when selected. A successful
   Fern build feeds a separate trusted preview workflow. Never substitute
   local credentials. Artifact publication belongs to main pushes and releases.
5. **Review.** Check CodeRabbit and human findings on the current revision.
   Confirm a maintainer approval covering code ownership and squash-only rules.
   Inspect failed step logs before reruns. No recurring flake was established.
   Report missing fork approval or rerun authority to the maintainer through
   the run report. Never push speculative CI probes.

## Contributor settings and existing requests

Use the contributor name and email from the current Milo profile. Verify the Git author, commit signature and DCO sign-off on every commit. Use `git commit -S -s`. Omit AI attribution and generated trailers. If a required disclosure conflicts with these settings, hold publication for review.

Check existing claim threads in this order: [#856](https://github.com/dsx-ai-factory/workload-map/issues/856), [#853](https://github.com/dsx-ai-factory/workload-map/issues/853), [#859](https://github.com/dsx-ai-factory/workload-map/issues/859), [#855](https://github.com/dsx-ai-factory/workload-map/issues/855), [#852](https://github.com/dsx-ai-factory/workload-map/issues/852). Check for earlier comments from the configured GitHub account on each issue. Read the existing plan and replies, check current assignments and competing PRs, and never repeat a claim. Wait for a maintainer to assign the issue to the configured GitHub account before starting implementation. Recheck assignment before opening the PR. Never self-assign. Continue screening other eligible code issues while waiting. Follow the live project rules and the cap in the registry.
