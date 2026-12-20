---
name: grove
description: Select open Grove issues, trace Kubernetes operator changes and verify PR checks for ai-dynamo/grove.
---

# Grove contribution skill

Canonical repository: https://github.com/ai-dynamo/grove
Target branch: `main`
Milo E2E selection: changes
Milo E2E checks: E2E -, Kubernetes compatibility -

Start with the [command contract](../../references/commands.md) and
[queue policy](references/queue-policy.md). The 2026-12-19 bootstrap added
dashboard visibility only. Check current authorization in the
[registry](../../references/project-contribution-limits.md). Use the
[bootstrap report](references/bootstrap-report.md) for sources and limits,
the [learning log](references/learning-log.md) for precedents and the
[shared contribution protocol](../../references/contribution-quality.md)
for contribution work.

## Issue selection

- **Find an open Grove issue that describes the change.** Check the current
  guide, issue forms and workflow. Use the bug, enhancement or documentation
  form as appropriate. Questions go to Discussions. Keep security findings
  private under `SECURITY.md`.
- **Check for work already underway.** Read assignments, issue body, comments,
  timeline and linked PRs. Search all PR states by number, distinctive title,
  error and affected paths. Compare files and current `main`. Even an
  unassigned issue can have an active fix, as in [#1099](https://github.com/ai-dynamo/grove/issues/1099).
- **Prove the failure survives admission and defaulting.** Compare a real
  stored object with the test fixture. For reconciliation, check the second
  sync and a legitimate change. For validation, exercise create, update,
  deletion and re-creation where existing objects can differ from new ones.
- **Check the design record.** For a Grove Enhancement Proposal (GREP),
  use the tracking issue number, `docs/proposals/NNNN-template/README.md`
  and a numbered directory. Run `make update-toc` and `make verify-toc`.
  Check for separate implementation PRs before building on an accepted GREP.

## Where to change behavior

- `operator/cmd/main.go` loads `--config`, builds the manager and scheduler
  registry, synchronizes topology and starts webhooks before controller
  registration. Follow `operator/api/config` for defaults and validation.
  Keep `operator/charts/values.yaml` and `operator/e2e/setup/grove.go` in sync.
- Start with `operator/api/core/v1beta1` for the stored PodCliqueSet (PCS),
  PodClique and PodCliqueScalingGroup. Check `v1alpha1` conversion and
  `operator/internal/webhook` for compatibility. The PCS component registry
  under `operator/internal/controller/podcliqueset/components` owns per-replica
  resources, revision history, services and autoscalers. Preserve fields the
  API server owns and wrap errors with context.
- `scheduler/api/core/v1alpha1` defines PodGang. Backend behavior belongs in
  `operator/internal/scheduler`. Check `Backend`, its registry, admission,
  `SyncPodGang` and `PreparePod` together. Trace Pod startup dependencies
  through `operator/initc` and CRD installation through `operator/cmd/install-crds`.
- Change source types and markers first. Run `make generate` and
  `make generate-api-docs`. Inspect generated helpers, both client modules,
  CRDs and `docs/api-reference`. Keep generated output reproducible.
  For user guides use `.agents/skills/grove-user-guide/style-reference.md`.

## Validation

Follow the [host limits](../../references/execution-guardrails.md). These
are upstream commands for a prepared Grove checkout. Record skipped gates.
Go 1.26.11 is pinned in the modules and CI. Run package tests from the owning
module. The root Makefile coordinates the modules.

| Change | Focused proof and wider gates |
| --- | --- |
| Operator configuration | From `operator/` run `go test ./cmd/cli -run '^TestLoadAndValidateOperatorConfig$'`. For chart wiring use `go test ./charts -run '^TestCRDInstallerAlwaysRuns$'` or `helm template grove charts --show-only templates/deployment.yaml`. |
| Admission or reconcile | From `operator/` use `go test ./internal/webhook/admission/pcs/...` or `go test ./internal/controller/podcliqueset/components/...`. Add adjacent tests and check API defaults with envtest. `make test-unit` in this module sets up envtest and runs with `-race`. |
| Hooks and CI | At the root, `make install-hooks` configures the clone. Check actual hook execution because the tracked scripts have a `.sh` suffix. Run the documented gates explicitly. `make validate` covers generation, license headers, formatting, API docs, lint and proposal TOCs. `make check` adds a clean-tree assertion. `make test` runs `make test-unit`. `make build` builds the operator and init container. |
| Cluster behavior | Follow the [live validation recipe](references/bootstrap-report.md#live-validation). Choose the workflow's exact target and test pattern. Keep the kind smoke test and k3d E2E evidence separate. |

## Contribution and review

Verify `origin` is the fork of the contributor account and `upstream` is
Grove. Refresh `CONTRIBUTING.md`, any `AGENTS.md`, `.github/` and rules for
the actual base through authenticated `gh`. Verify the author's real name,
email and submission rights. Use `git commit -S -s` under Milo and
check the matching DCO trailer on every commit. Grove explicitly requires
sign-off. No separate verified-signature rule appeared in the sampled rules.

Use `.github/PULL_REQUEST_TEMPLATE.md`. Choose `/kind bug`, `/kind cleanup`,
`/kind documentation` or `/kind feature`, plus `/kind api` if appropriate.
Explain why, reference an open issue with a hash and its number, add
reviewer notes and preserve the release-note and docs blocks.
Use `Fixes` for work that closes the issue. For failing tests or flakes use
a non-closing reference and flag the template's comment request for the
human author. Write `NONE` for no API change. Describe upgrade impact and
include `action required` when users must act.

## Readiness and check cycle

Use the [shared readiness format](../../references/sweep-output-contract.md).
Inspect the latest attempts on the actual head and base in this order.

1. **Issue and DCO** — check `validate-pr-issues` after body edits and inspect
   the full commit range. Reconfirm the referenced issue is still open.
2. **Build, Check and Test** — `test`, `build` and `check` run independently.
   Read the initiating failure and its logs before considering a single
   authorized rerun. No recurring flake was verified.
3. **Trusted branch** — match `pull-request/<number>` to the PR head. A
   copy-pr-bot hold needs a trusted vetter for that SHA. A prior grant or
   green PR workflow alone cannot establish coverage.
4. **E2E and compatibility** — on that branch, `changes` selects any file
   under `operator/` or `.github/`. The matrix waits on that filter and the three CI jobs,
   then Kubernetes 1.34 smoke tests follow. For other paths verify the
   successful skip steps in the mirror run. Missing trust, skipped checks
   and executed suites require distinct evidence. See the [required
   contexts](references/bootstrap-report.md#branch-and-workflow-gates).
5. **Review and base** — inspect CodeRabbit if present, outstanding threads,
   fresh code-owner approval and any extra approval for unattributed
   changes. Verify the branch is up to date with its base. Refresh
   `gh api repos/ai-dynamo/grove/rules/branches/main`. Maintainers control
   squash merging. Release publication is separate from PR validation.

## Contributor settings and existing requests

Use the contributor name and email from the current Milo profile. Verify the Git author, commit signature and DCO sign-off on every commit. Use `git commit -S -s`. Omit AI attribution and generated trailers. If a required disclosure conflicts with these settings, hold publication for review.

Check existing claim threads in this order: [#1070](https://github.com/ai-dynamo/grove/issues/1070), [#1069](https://github.com/ai-dynamo/grove/issues/1069), [#1063](https://github.com/ai-dynamo/grove/issues/1063), [#1065](https://github.com/ai-dynamo/grove/issues/1065), [#1064](https://github.com/ai-dynamo/grove/issues/1064). Check for earlier comments from the configured GitHub account on each issue. Read the existing plan and replies, check current assignments and competing PRs, and never repeat a claim. Skip issues assigned to anyone else unless the maintainer explicitly transfers ownership. Continue screening other eligible code issues while waiting. Follow the live project rules and the cap in the registry.
