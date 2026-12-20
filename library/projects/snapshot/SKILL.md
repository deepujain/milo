---
name: snapshot
description: Select approved work and verify Kubernetes checkpoint and restore changes for ai-dynamo/snapshot.
---

# Snapshot contribution skill

Canonical repository: https://github.com/ai-dynamo/snapshot
Target branch: `main`
Warp Speed E2E selection: Detect e2e changes
Warp Speed E2E checks: CPU / CPU checkpoint/restore, CPU / Snapshot stores, CPU pod groups / Two-node CPU checkpoint/restore, GPU / Run Snapshot, Frameworks /, PR E2E / PR E2E

Use the [command contract](../../references/commands.md) and
[queue policy](references/queue-policy.md) first. Bootstrap on 2026-12-19
enabled dashboard visibility only. Read the current registry for authorization.
See the [bootstrap evidence](references/bootstrap-report.md) and
[learning log](references/learning-log.md) for sources and limits. Refresh
`CONTRIBUTING.md`, `AGENTS.md`, `.github/` and the rules for the actual base
through authenticated `gh` before contribution work. Follow the
[shared contribution protocol](../../references/contribution-quality.md).

## Issue selection

- **Select an open issue approved by a maintainer.** Every ordinary PR
  must be tied to an issue labeled `approved`. Wait for the label before
  significant work. Use the matching bug, feature or documentation form even
  via CLI. Questions go to Discussions. Route vulnerabilities and exposed
  secrets privately under `SECURITY.md`.
- **Check for active work and replacements.** Read assignments, comments,
  linked PRs and stacks. Search open, closed and merged PRs by number, title
  phrase, error and path. Compare actual changed files and current base
  behavior. Pass over claimed work even when the issue is unassigned.
- **Agree on API and storage compatibility first.** Substantial capabilities,
  public API and architecture changes need a Snapshot Enhancement Proposal
  (SNEP) before implementation. Follow `docs/design/README.md` and the
  repository's `snep` guidance. Use the issue number as the directory prefix,
  start from the template and run `make update-toc` and `make verify-toc`.

## Choose the owning code

- Start with `api/v1alpha1` for resource types and `api/podcontract` for Pod
  construction, validation, annotations and conditions. Run `make generate`
  after type changes. Review generated Go, embedded CRDs and the matching
  `charts/snapshot/crds` copy together. Never edit generated output by hand.
- The operator manager binds a `PodSnapshot` to `PodSnapshotContent` and mirrors
  status. In `operator/internal/controller`, verify which fields survive
  `TrimPodForCache`. Use an optimistic patch for claims. Never submit a
  trimmed Pod to Update or Apply. Extend the transform and its test together.
- The Linux node daemon in `agent/cmd/agent` loads configuration and drives
  `agent/internal/controller` and `agent/internal/executor`. Trace CRIU, CUDA and PageBroker
  storage failures through cleanup and reported status. Group members use
  `coordinator` sessions. Keep NATS behind the session API.
- Restore Pods use `nvidia.com/restore-from` and `SNAPSHOT_CONTROL_DIR`.
  Check `nvidia.com/Restored` and restored application state independently
  of HTTP readiness. For a new framework start with the workload and
  manifests in `docs/using-snapshot/` and the restore Pod contract.
- Use context logging, preserve wrapped errors and add table-driven tests for
  failure and success. Apply SPDX headers. Read `docs/development/naming.md`
  and `writing-docs.md` there before naming or documenting behavior. Update
  `CHANGELOG.md` for user-visible changes and record higher version floors in
  `docs/get-started/prerequisites.md`. Pin images by digest and refresh the
  agent baseline with `make capture-base-packages` when its base changes.

## Validation

Use the narrowest applicable command first. The following are upstream
commands from the repository root unless a directory is specified. Respect
[host limits](../../references/execution-guardrails.md) and record unrun gates.

| Boundary | Commands and evidence |
| --- | --- |
| Go 1.27.5 workspace | Start with a package test or `make -C operator test`. Linux amd64 runs `make check`, `make test`, `make build`. The serial check regenerates, formats, tidies, lints, scans and requires a clean tree. On macOS the Docker targets `make linux-test` and `make linux-build` cover the agent. |
| API and controller | `make verify-crds` before regeneration, then `make generate` and inspect both copies. CI also runs `go test -tags snapshot_e2e ./...` in `operator/` and `make test-integration` at default and `ENVTEST_K8S_VERSION=1.32.0`. |
| Storage and images | `make pagebroker-check-generated` checks Go bindings. `make -C agent test-pagebroker` needs the C++20 image dependencies. Check agent base changes with `make verify-base-packages`. |
| Chart and docs | `make helm-lint`, `helm unittest charts/snapshot/` with helm-unittest 1.3.0, `make verify-toc` and `make verify-troubleshooting-steps`. |
| Python and dashboard | Python 3.12+ with uv. A cluster-free example is `uv run --locked --project e2e pytest e2e/tests/test_pr_e2e_workflow.py`. In `dashboard/` use Node 24, `npm ci`, `npm test`, `npm run typecheck`, `npm run validate-data -- --strict` and `npm run test:browser` with Chromium. |

## PR and review

Use a verified fork of the contributor account and confirm its base and
head remotes. The human author must personally review the entire diff,
understand it and have submission rights. Upstream welcomes AI assistance.
Attribution is optional. DCO sign-off is required on every commit, including
follow-ups. Verify the author identity and use `git commit -S -s` for both
the signature and the matching `Signed-off-by` trailer. Confirm verification
on GitHub when publication is authorized.

Use Conventional Commits for subjects and the squash PR title. Choose
`feat`, `fix`, `docs`, `ci`, `build`, `refactor`, `perf`, `test` or `chore`,
an optional scope and an imperative summary. Keep
`.github/PULL_REQUEST_TEMPLATE.md` fields for type, why, issue, test method
and limits, reviewer notes, release note, docs and checklist. Put the actual
`Fixes #` reference with its number in visible prose. Use `NONE` for no API
change and include `action required` when upgrading requires action. Only
claim completed checks. Keep comparisons in Warp Speed's managed testing
comment. Use follow-up commits on the same branch during review. Track each
thread and re-review request for the human author. Maintainers own merging.

## Readiness and check cycle

Use these ordered groups before the [shared readiness rows](../../references/sweep-output-contract.md).
Refresh `gh api repos/ai-dynamo/snapshot/rules/branches/main` and examine the
latest runs for the actual PR head and trusted mirror.

1. **Issue and identity** — `PR links an approved issue`, DCO and verified
   signatures. Drafts defer the issue test. Label changes trigger validation
   again. Only maintainers may grant `skip-issue-check`.
2. **Required CI** — `check`, `build`, `test`, `e2e-static` and CodeQL
   `Analyze Go`. Together with the issue job these are the six required
   contexts observed on `main`.
3. **Additional CI** — `benchmark-dashboard` runs independently. `check`
   precedes `cuinterpose CPU checks`, `cgrouphold generated BPF object`,
   `helm-test` and `pagebroker-image`.
4. **Mirror and images** — verify `pull-request/<number>` matches the head.
   Outside trusted automatic mirroring a maintainer must vet that SHA with
   `/ok to test <sha>`. Record a missing mirror as unverified. Inspect
   `Detect e2e changes`, repository validation, image digests, agent bundle
   and operator test hooks. Check the separate `CuInterpose GPU tests` on
   matching paths.
5. **PR E2E** — candidate images feed CPU, store and two-node Pod group
   suites. GPU and framework runs wait on CPU, stores, validation, bundle
   and images. The aggregate also waits on Pod groups. Accept an intentional
   no-suite result only with the workflow's filter decision and passing
   aggregate. See the [live test recipe](references/bootstrap-report.md#live-validation).
6. **Automated review** — inspect CodeRabbit and Copilot findings, including
   review bodies and outstanding threads. Both exclude drafts from automatic
   review at this revision. Recheck after promotion and after changes.

No recurring flake was established. Diagnose the first failing job before an
authorized rerun. Preserve the candidate tag and verify the digests for each
attempt. Never substitute a run using default-branch images for PR evidence.
Report trust or infrastructure gaps separately from the six required contexts.
Recheck owner approval after the last push, stale approvals, open threads and
mergeability. One current code-owner approval is the minimum on `main`.
