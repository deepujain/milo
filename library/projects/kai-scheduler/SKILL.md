---
name: kai-scheduler
description: Select unclaimed KAI-Scheduler work, trace Kubernetes scheduling and binding, and check fork PRs against project policy and CI.
---

# KAI-Scheduler contribution guide

Canonical repository: https://github.com/kai-scheduler/KAI-Scheduler
Target branch: `main`
Warp Speed E2E selection: Check if build and test are required, Prepare E2E Buckets
Warp Speed E2E checks: Run E2E Tests, Run NUMA suite, Run E2E Upgrade Tests, Run E2E GitOps Tests

Follow the [command contract](../../references/commands.md), [queue policy](references/queue-policy.md)
and [shared contribution rules](../../references/contribution-quality.md). Check the
[bootstrap evidence](references/bootstrap-report.md) and [lessons](references/learning-log.md).
Refresh `AGENTS.md`, `CONTRIBUTING.md`, the relevant component notes and live rules
before acting. This 2026-12-19 profile awaits verification on a real contribution.

## Issue selection

- **Skip anything assigned.** Upstream considers an issue, PR or other work item with any assignee taken. Check again before implementation.
- **Check for work already in progress.** Read the issue body, comments, timeline, linked development and earlier PRs in every state. Search by number, distinctive title, error, symbol and path. Compare changed files and tests against current main. Even `good first issue` and `help wanted` can have active fixes.
- **Establish the direction first.** Features, behavior or API changes and non-trivial fixes need an issue first. Trivial fixes and docs are exempt. Check maintainer direction and agree on design for large features. Use `docs/contributing/ISSUES.md` and the applicable issue form.
- **Prefer reproducible, independent changes.** Capture versions, manifests, queue and PodGroup state, fit errors and a failing test. For vulnerabilities follow `SECURITY.md` privately. Keep proposed reports private until explicitly authorized.

## Find the owning code

- Helm installs the operator. Trace `Config` and `SchedulingShard` through `pkg/operator/controller` and `operands` to the workload. Check both operand registration and watched kinds.
- Trace pod admission, grouping and queue state through `pkg/admission`, `pkg/podgrouper`, `pkg/podgroupcontroller` and `pkg/queuecontroller`. Follow `cmd/scheduler/app/server.go` into `pkg/scheduler/scheduler.go`. Each session executes configured actions. Register new actions or plugins in the corresponding `factory.go` and verify shard activation.
- Preserve `framework.Statement` rollback and resource accounting on failures. Follow a committed placement through the BindRequest and `pkg/binder/controllers` for asynchronous binding, retries and status updates. Test both failures and unaffected placements.
- API types, clients, constants and shared resource and PodGroup helpers belong to the separate `github.com/kai-scheduler/api` module. Stop for coordination if it must change. Consume a released version here, never commit a local `replace`, and check `pkg/helmhooks/apply_crds.go` for upgrades.
- Group imports as standard library, external and internal. Put context first, explain only non-obvious reasons in comments, use `git mv` for moves and run `make gen-license` for new NVIDIA Apache-2.0 headers. Guard scheduler V(5+) work inside `log.InfraLogger.V(5).Do(...)` at the intended level.
- Change kubebuilder markers and source interfaces. Register mocks in the Makefile and run `make manifests generate-mocks`. Never hand-edit generated CRDs, RBAC, mocks or `zz_generated*` files.

## Validation

Use [bounded execution](../../references/execution-guardrails.md). Start with the affected case.
Upstream's full checklist is `make build validate test`. Reserve broad Docker, cluster
and benchmark work for an authorized suitable runner. Record missing evidence.

| Area | Command or proof |
| --- | --- |
| Scheduler | `go test -run '^TestHandleAllocation$' ./pkg/scheduler/actions/allocate` is one example. Use adjacent tests and scheduler test fixtures. Put cross-action cases in `actions/integration_tests`. Run `make benchmark` for allocation hot paths. |
| Controllers | Run `make envtest` then `export KUBEBUILDER_ASSETS="$(bin/setup-envtest use 1.35.0 -p path --bin-dir bin)"`. Verify the asset directory. Use `go test` for plain suites and `go tool ginkgo -v --focus 'Reservation pod race condition' ./pkg/binder/controllers/integration_tests` for the binder race spec. |
| Generated files and Go | Go 1.26.10. `make validate` regenerates manifests, licenses and mocks, runs formatting, vet and golangci-lint, then checks `git diff --exit-code`. Include all intended generated changes. `make test` runs chart tests and non-E2E Go tests with coverage. |
| Cluster | In an isolated environment with Docker, Helm, kubectl and kind, verify the cluster name is unused before `./hack/run-e2e-kind.sh --local-images-build`. Inspect setup and Ginkgo results directly. Cleanup can mask failures. Use `test/e2e/modules` waits and `test/e2e/suites` workloads. See the report for CI filter differences. |
| Headlamp and docs | Read `headlamp-plugin/AGENTS.md`. Node 26 in CI runs `make headlamp-plugin-build` for npm ci, lint, tsc, tests and build. Changes under `docs/scale-tests/` also run `node --test docs/scale-tests/*.test.js`. |

## Fork and PR workflow

Use authenticated `gh` for GitHub reads. Verify remote URLs and the contributor
account's identity. Use the canonical repo as upstream and a descriptive branch
on the contributor account's fork for authorized work. Verify transport separately.
Sign and sign off every commit under the shared rules. Upstream checks DCO
against the commit author. Its `CLA.md` contains DCO 1.1.

1. Follow `docs/contributing/PR.md`. Open as **draft** only with publication authority.
   Use an imperative Conventional Commits title, optional scope from `validate-pr-title.yaml`,
   and `!` for breaking changes. Fill the live template's Description, Related Issues
   (`Fixes #N` when applicable), Checklist, Breaking Changes and Additional Notes.
2. For behavior changes use `make changelog` once with `KIND` (Added, Changed, Performance,
   Fixed or Removed), `BODY` under 20 words, `AUTHOR` set to the contributor account
   and `ISSUE` set to the PR or issue number. Update that fragment with the PR number
   once available. Never write a fragment by hand or edit `CHANGELOG.md`.
   Run `make changelog-preview VERSION=v0.0.0`. Docs, refactor, test and CI changes
   use `skip-changelog`, dependency bumps use `dependencies`. Leave missing labels
   to an authorized maintainer.
3. Recheck current checks, reviews, resolved threads and branch rules after each push.
   No automatic CodeRabbit review is configured. Apply [the shared readiness format](../../references/sweep-output-contract.md)
   with these ordered project categories, then the universal status rows.

## PR readiness categories

1. **Policy** covers DCO Check, Validate PR Title and Validate Changelog.
2. **Build and tests** covers path selection, Headlamp Plugin Build, applicable dashboard tests, Validate & Test, Build and advisory FOSSA results.
3. **Coverage and performance** covers Code Coverage Report, Coverage Gate and applicable Performance Benchmarks.
4. **E2E** covers bucket planning and reports, Mokka NUMA, upgrade, the Run E2E Tests gate and the separate GitOps job.
5. **Approval Gatekeeper** tracks two distinct trusted approvals for external authors. Separate this merge condition from readiness for human review.

Human review readiness requires a non-draft, conflict-free PR with applicable
technical checks satisfied and no unresolved actionable findings. For merge
readiness also verify current approvals, last-push review, resolved threads,
strict required checks and the squash merge queue. Readiness grants no write authority.
