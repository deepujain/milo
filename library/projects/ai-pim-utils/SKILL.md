---
name: ai-pim-utils
description: Local internal project adapter for investigating and contributing to ai-pim-utils on NVIDIA GitLab.
---

# ai-pim-utils contribution adapter

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Snapshot: 2026-09-23, main at 88d0231fac4dcd167f3b85923dfad45b386382cb.
Canonical repository: https://gitlab-master.nvidia.com/ai-cli/ai-pim-utils
Local checkout: /Users/dejain/nvidia/oss/ai-pim-utils

Read the [shared contribution protocol](../../references/contribution-quality.md). Read the [bootstrap report](references/bootstrap-report.md) only when refreshing this adapter or when a decision needs its source evidence. This internal profile is locally excluded from Git; do not publish it to the public Skippy repository.

## Status and scope

Source bootstrap is complete; live issue screening is blocked on GitLab API authentication. No viable issue has been fully qualified. The user requested issue selection only, with no implementation or publication cycle.

## Repository-owned skills

Read current AGENTS.md and .agents/skills/ in the target checkout. Its six contributor skills are git-workflow, using-glab, testing-ai-pim-utils, use-modern-go, adding-new-cli, and using-jq-safely. Forty separate .skills/ guides cover using the shipped tools. Microsite skills are nested under microsite/site/.agents/skills/.

## Repository contract

The git-workflow and using-glab skills require trunk development on main and prohibit feature branches and merge requests. For future authorized edits: find/create an issue, mark in progress, test first, reference the issue in commits, rebase before a normal push, and close only after successful push. Never force push or bypass hooks. Do not apply generic PR queue workflows here.

## Architecture and commands

Go version is 1.26.6 in go.mod and CI. cmd/<cli> owns Cobra commands; pkg owns service clients; internal/bootstrap owns shared initialization/auth; internal/config owns runtime settings; internal/telemetry and internal/selfupdate own shared services. clis.yaml is the registry. cmdgen consumes commands.yaml; Callisto consumes callisto.yaml. Modify generator inputs/templates, never generated *_gen.go directly.

Use dependency injection, command context and Cobra output writers. Read docs/INTERFACE_PLACEMENT.md and docs/MODERN_GO.md before relevant edits. Preserve auth boundaries, serialization and cancellation. Command help is authoritative for syntax. Tests must check behavior rather than placeholders or constructor smoke checks.

Commands: make help; go test ./path/to/package/...; make test; make check; make modernize-check; make generate-cmdgen for the local cmdgen lane. make generate also invokes Callisto generation. CI uses make check-static and make test-coverage-ci. No Go executable was found in this shell; tests/build have not run.

## Access and selection

SSH Git reads work. HTTPS Git has no usable credentials. glab 1.119.0 is installed but this host is unauthenticated; browser OAuth also requires a configured application ID. Do not equate SSH clone access with issue API access. Read live issue bodies/comments, ownership and overlapping work before classifying candidates as viable. The bootstrap report lists active migrations and blocked adoption work found in source; avoid independent work across those boundaries without coordination.

## Refresh

Refresh main, current repo skills, issue state, API access and toolchain before further work. No contribution target or automatic publication is configured. If reporting a future PR Repair, use the [shared output contract](../../references/sweep-output-contract.md), adapted only through the live repository workflow.
