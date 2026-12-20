---
name: run-ai
description: Select approved Run:ai issues, locate the owning Kubernetes or control-plane service, and verify fork PRs through public checks and maintainer-triggered CI.
---

# Run:ai contribution guide

Canonical repository: https://github.com/dsx-ai-factory/run-ai
Target branch: `main`

Use the [command contract](../../references/commands.md), [contribution protocol](../../references/contribution-quality.md)
and [queue policy](references/queue-policy.md). The [registry](../../references/project-contribution-limits.md)
controls participation. Check the [bootstrap report](references/bootstrap-report.md)
and [learning log](references/learning-log.md) against current upstream policy.
Service commands are provisional until exercised on a real change.

## Issue selection

- **Check approval and ownership.** Look for `good first issue` or `help wanted`.
  The maintainer-set Priority field indicates urgency. Check the claim discussion,
  assignees and current labels. The contributor should claim an available issue by
  comment only with communication authority. Discuss a new feature before implementation.
- **Require one approved issue.** Each ordinary PR must be tied to an issue labeled
  `issue/approved` by a maintainer. Verify exactly one open Development link via
  `closingIssuesReferences`. A draft skips this check until ready for review.
- **Check competing work across branches.** Read the issue body, comments, timeline
  and linked development. Search open, merged and closed PRs by number, distinctive
  title, error and paths. Follow replacement and backport links and compare files.
  Approval of the issue leaves ownership and scope to be checked separately.
- **Keep security reports private.** Follow `SECURITY.md` for NVIDIA PSIRT.
  Keep vulnerabilities and exposed secrets off GitHub, including advisories.
  Keep any proposed contact in the run report unless separately authorized.

## Locate the change

Read `CONTRIBUTING.md`, `AGENTS.md`, the nearest service guides, `CODEOWNERS`,
`artifact-metadata.json` and the service Makefile on the target branch.

- Trace UI, CLI or REST input through `control-plane/` to desired state, then
  through `runai-cluster/cluster/agent` to cluster resources. Check the return
  path in `cluster-sync`. Test both sides when validation is duplicated.
- For workload composition use `control-plane/workloads-and-policies/composer/AGENTS.md`
  and `composer_v2`. Leave legacy `composer_v1` alone. Prefer Karta mappings for
  new kinds and `anyworkload-controller/plugins` for lifecycle hooks. Register
  builders in that controller's `cmd/main.go`.
- Keep service tests beside the behavior. Preserve SPDX headers, wrap Go errors
  with `%w`, name table cases and follow local Ginkgo/Gomega suites. Justify new
  modules. Exercise IPv4 and IPv6 for address handling, including bracketed hosts.
- Flag user-facing documentation needs. Only edit `docs/` when explicitly asked,
  after reading `docs/AGENTS.md`. Document shipped behavior. Edit the command
  definitions under `control-plane/runai-cli` or service specs in `swagger/source`.
  Never hand-edit `docs/reference/cli/runai/` or `control-plane/infra/openapi/build/_build/`.

## Local checks

Run a focused regression first. Change into each affected service directory for
`make build test lint validate`, checking which targets it defines. Several
Makefiles use Docker and derive mounts from the working directory. At the root,
only `make validate` checks CODEOWNERS syntax. Build, test and lint print `NA`.

| Changed surface | Additional checks |
| --- | --- |
| Go | Follow the module's `go.mod`. Run `gofmt -l .`, focused `go test`, `make lint` and `govulncheck ./...` where applicable. |
| Python or JS/TS | Use Ruff 0.15.15 on changed Python files. In the Node package use `npm ci --ignore-scripts` and `npx --no-install eslint` on changed files. The frontend uses Node 22+, npm 10+, `npm run typecheck` and `npm test`. |
| Control-plane chart or Actions | Run `helm dependency update`, `helm lint` and `helm template` against `control-plane/control-plane-chart`. Use `actionlint` for workflow edits. |
| E2E sources | From `e2e/` with Node 22 run `npm ci --ignore-scripts`, `./node_modules/.bin/eslint . --ignore-path .eslintignore --ext .ts --quiet`, `npm run typecheck` and `npm run test:unit`. These checks run offline. |
| Fern docs | From the root run `tools/materialize-fern-versions.sh --fetch` and `python3 ./tools/check-fern-nav.py fern`, then `fern check` inside `fern/`. Use `fern docs dev` for preview. |

## Fork and review

Use `upstream` for Run:ai and `origin` for the contributor account's fork. Prefer
`main`. Confirm any supported release target in `SUPPORT.md` and with maintainers
before preparing a backport. Each external commit needs a DCO sign-off matching
its author name and email (`git commit -s`). Honor any separate signing requirement.

Keep one concern per PR. Use a clear present-tense title around 70 characters
or fewer. Fill Description, Issue reference and Checklist in the current template.
Use a closing keyword such as `Fixes` with the issue number on `main`. A release
PR needs a manual Development link. Verify the link even if the body says
`Relates to`. The contributor must personally review the entire diff and understand
all AI-assisted work before submission. Keep confidential or export-controlled
material out of third-party tools.

## PR readiness categories

Use these in order before the [shared status rows](../../references/sweep-output-contract.md).
Refresh check selection and results for the current head and actual base.

1. **Issue and DCO**. Check `PR links an approved issue` and `dco / dco-check`.
   Issue label and state changes can trigger revalidation. Preserve any fork
   workflow approval hold.
2. **Public checks**. The `PR-fast (fork-only)` guard starts DCO, PR checks,
   actionlint, base image scans and service discovery. Discovery feeds service
   targets and Docker build validation. Check TruffleHog, Fern and E2E public
   checks where applicable, plus focused local proof.
3. **Full pipeline**. A reviewer with write or admin access must authorize
   `/ok-to-test` or `/retest` for a fork. The dispatcher rechecks the head SHA
   and passes the merge SHA as the build pin when available.
   Require `Validate Successful Run` on that head. Public checks and pipeline
   labels alone cannot establish this result. Record inaccessible logs and the
   maintainer action needed. No recurring flake was established at bootstrap.
4. **Review findings**. Resolve applicable human and CodeRabbit findings against
   the current diff. Check path ownership separately from the automation.
   Merge requires relevant code-owner approval, at least one approval overall
   and the successful full pipeline. Recheck live protections.
