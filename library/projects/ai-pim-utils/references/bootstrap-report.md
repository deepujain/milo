# ai-pim-utils bootstrap report

Snapshot: 2026-09-23, main at 88d0231fac4dcd167f3b85923dfad45b386382cb.
Canonical repository: https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils
This internal report remains local and Git-excluded.

## Observed contribution contract

Source: AGENTS.md and .agents/skills/git-workflow/SKILL.md at the snapshot. Trunk development on main; no feature branches or merge requests. Issue-first and tests-first; normal push only, with hooks. LICENSE is Apache-2.0; repository access is authenticated NVIDIA GitLab, not publicly readable in this environment.

## Access proof

SSH ls-remote and full clone succeeded. HTTPS Git failed for missing username credentials. Anonymous project issues API returned HTTP 404 Project Not Found; web redirected to sign-in. glab auth status reports unauthenticated. Browser login stopped because the host has no configured OAuth application ID; no credentials requested in chat. NVInfo search located indexed product documentation, but did not supply live issue evidence. User asked for an approved OAuth application ID or existing authenticated CLI setup.

## Architecture and ownership map

README.md, AGENTS.md, clis.yaml and go.mod show a Go CLI suite: Cobra entrypoints in cmd, public service clients in pkg, shared bootstrap/config/telemetry/selfupdate in internal. Commands are generated through cmdgen or Callisto; generated code is not the owning edit boundary. Registry controls membership and release generation.

## Design, coding, and testing conventions

Six contributor skills under .agents/skills; forty tool-usage skills under .skills. AGENTS.md requires injected dependencies, command contexts, error returns, shared auth stores and behavior-focused tests. Help owns syntax; guides remain slim. Relevant source links:
- https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/blob/main/AGENTS.md
- https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/tree/main/.agents/skills

## Technology and toolchain map

Go 1.26.6; Make, golangci-lint, shellcheck, ast-grep, GoReleaser, cmdgen and Callisto. Commands sourced from Makefile and .gitlab-ci.yml. make help rendered the target list but emitted missing-go errors. No tests or build run; Go unavailable in PATH. Private Go modules also need authenticated access. Clone is clean on main.

## Accepted change precedent

Main history contains small issue-linked commits. Latest eight commits implement #889 incrementally; #881 and #882 isolate nSpect v2 foundation/configuration without changing existing routing. This is direct-main commit evidence, not proof of merged MR review. Source documents record explicit unvalidated live gates instead of claiming complete migration.

## Closed-unmerged patterns

Not inspected: live issue/MR API unavailable. Repository guidance prohibits MRs. docs/TEST_TIMING_AUDIT.md says declined issues #871/#875 must not be reopened by that audit; closure reasons remain unverified.

## Provisional issue leads

None is certified open, unassigned or free of overlap without live API reads.

| Issue | Source evidence | Assessment |
| --- | --- | --- |
| [#769](https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/issues/769) | docs/NSPECT_API_MIGRATION_MATRIX.md names export compliance as separate follow-up | Potential bounded feature, but needs actual issue scope, v2 contract and auth checks |
| [#794](https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/issues/794) | Same matrix names on-demand OSS/secret/malware/IaC scans | Potential feature; async job and write contracts make it higher risk |
| [#736](https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/issues/736) | Same matrix links exception-approval contracts | Hold until actual TAVA semantics and ownership established |
| [#889](https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/issues/889) | docs/PAGINATION.md and latest eight commits | Active broad migration; avoid overlap |
| [#879](https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils/-/issues/879), #881, #882 | docs/NSPECT_API_MIGRATION_PLAN.md and validation/nspect-v2-readiness.md | Work underway; native adoption blocked on route/token support |

A potentially smaller follow-up is the remaining context/timing fixtures identified in docs/TEST_TIMING_AUDIT.md, but this is a source lead, not a verified open issue. Do not weaken timeout coverage or reopen declined flaky-test issues.

## Unknowns and refresh triggers

Need authenticated API reads to list open issues, read comments/assignees, inspect recent closures and eliminate duplicates. Then rank independent small fixes before features requiring service-side enablement. No issue creation, claiming, code changes, commits, pushes or MRs were performed.

## Local scaffold limitation

The shared bootstrap helper was attempted but interrupted after unescaped template backticks unexpectedly invoked a GitHub login. No login authorization was completed. Wrote this local adapter directly instead; no unrelated helper patch was made.
