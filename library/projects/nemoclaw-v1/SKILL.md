---
name: nemoclaw-v1
description: Orchestrate contributions to NVIDIA/NemoClaw's v1 Rust and OpenTofu architecture, targeting v1 and following its live lifecycle, validation, and publication contracts. Use for explicit NemoClaw v1 work and PRs based on v1, not main/v0 work.
---

# NemoClaw v1 Contribution Adapter

Canonical repository: https://github.com/NVIDIA/NemoClaw
Target branch: `v1`
Warp Speed discovery: branch project

This is a distinct branch project. The dashboard shows it as its own NemoClaw
v1 card, scoped to PRs whose base is `v1`; the NemoClaw card keeps PRs into the
default branch. A run started from this card is scoped to v1. Its Issues tab
lists issues labeled `v1`, its Review tab review requests on PRs into `v1`, and
its Receipts PRs merged into `v1`; the NemoClaw card leaves all three out.

Warp Speed issue label: v1
Warp Speed E2E checks: Lifecycle, Live / Docker, Live / Kind
Warp Speed E2E selection: Rust desired-state / plan / Select checks

v1 has no Advisor gate and no dispatched E2E. Its E2E runs inside CI: on PR
open, reopen and push, `plan / Select checks` picks the suites from the changed
files, then the Lifecycle suites and the Live Docker and Kind tests run on each
platform the plan selects. A change that needs no suite, such as docs only,
skips them all; that is not applicable, not missing.

CodeRabbit: settle every finding. v1 requires every review conversation
resolved before merge, so every CodeRabbit finding, minor and quick-win
included, is worked in a repair round; this replaces the NemoClaw adapter's rule
that a minor finding on a green head starts no round. A new finding is
challenged first on its thread, as the NemoClaw adapter says, with no code
change for it. When CodeRabbit accepts the challenge (it withdraws the finding,
calls it optional, or agrees the code is right), reply that it stays as agreed
and resolve the thread. When it does not accept it, or does not answer, fix it
in the next push, reply with the commit that fixes it, and resolve the thread.
A PR is not ready for review while a CodeRabbit thread is open.

## Orchestration and scope

Read the live [warpspeed entrypoint](../../warpspeed/SKILL.md),
[command contract](../../references/commands.md), relevant playbook and
[contribution quality protocol](../../references/contribution-quality.md).
Use the current shared graph, receipts, output contract, and learning loop;
do not copy those instructions into this adapter.

Resolve `nemoclaw-v1` to this adapter. A PR URL belongs here only when its
current base is `v1`. Keep scope branch-specific for Repair, Goal, Status,
Learn, and issue selection. Do not retarget an existing main PR or modify v0
branches as part of a v1 command. Verify canonical remotes, base, head, and
existing worktrees before writing. New branches start from refreshed upstream
v1, use the user's requested name or `codex/` default, and PRs target v1.
Never switch or reset an unrelated checkout merely to obtain this branch.

Creating this adapter configures guidance only. It starts no contribution,
goal, worker, or schedule and does not add v1 to an all-project run implicitly.
An all-project run can route an already-scoped v1 PR here, but must not perform
the same PR work twice or add a second repository queue.

The queue belongs to `NVIDIA/NemoClaw`, across branch lines. Use the existing
NemoClaw registry target and live per-author cap, count all authored-open PRs
in the repository immediately before publication, and take the lower limit.
Do not add the two adapters' limits or infer a separate v1 target. The user's
20% daily allocation guides contribution size, not a new numeric PR cap.

## Read live v1 authority

Read v1's AGENTS.md, WRITING.md, README.md, docs/design/scope.md, affected design
pages and component guidance, CONTRIBUTING.md if present, and the actual v1
skills. Use trusted base-branch guidance rather than proposed PR policy edits.
Load only the skill relevant to the current stage. The
[bootstrap report](references/bootstrap-report.md) records the observed branch
differences and refresh requirements.

Main's contributor/maintainer skills may supply applicable workflow meaning,
but must not override v1's contracts. Do not import main's npm commands, DCO
or signing examples, CodeRabbit/Advisor gates, dist artifacts, image publisher
receipts, or main-branch synchronization by assumption. Discover each from
current v1 policy, effective rules, workflows, and authorized direction.

For deeper judgment, read the available personal skills directly:

- [v1 architecture]({{you.home}}/.codex/skills/nemoclaw-v1-architecture/SKILL.md)
  for component ownership, graph, runtime, and recovery decisions.
- [Rust systems design]({{you.home}}/.codex/skills/rust-systems-design/SKILL.md)
  for Rust types, ownership, async behavior, and library integration.
- [v1 contribution]({{you.home}}/.codex/skills/nemoclaw-v1-contribution/SKILL.md)
  for the user's standing ownership, status/diagnosis/resume modes, checkpoints,
  and meaningful qualification. Preserve those user instructions if a generic
  recipe would stop prematurely or mutate during a status request.

These local references are optional on another host; if absent, report the
missing reference and use live repository contracts. Do not reconstruct or
vendor Warp Speed inside the target checkout.

## Select work

- Confirm that the problem exists on current v1. An issue's v1 label alone
  does not prove this, and repository-wide issue numbers span both lines.
- Inspect issue bodies/comments, linked PRs, title/error/path searches,
  assignees, accepted direction, merged fixes, and in-flight v1 changes.
- Prefer one bounded user-visible failure or lifecycle gap whose owner and
  validation are accessible. An unassigned issue is not proof of availability.
- Use one reproducible provider/API/model/harness/platform/ownership tuple for
  qualification. Separate simulated lifecycle proof from live inference.
- Do not create features merely because the architecture talk listed them.
  Match current accepted scope and coordinate unresolved design decisions.

## Shape the change before writing it

Before any code, write down three things from current v1 evidence, and let
them set the change's size and place:

1. **What the user sees today.** Run or read the failing path and quote the
   message or behavior. An issue's "Done when" list is the most the change may
   do, not a target. When the current output already names the failure, the
   change is the smallest one that closes a gap a user would still hit, or none:
   #14713 was closed because OpenTofu's "no space left on device" already said
   enough, and 846 lines of diagnostic parsing, graph lookups and new error types
   were not worth it. A message fix that merged was 85 lines (#14695).
2. **Which component owns the cause.** When the cause sits in Fabric, OpenShell,
   a harness adapter or another pinned dependency, do not add a NemoClaw plan
   check, onboarding branch or special case keyed on one harness, provider or
   version. That encodes the other component's limitation here and is removed
   once it is fixed (#14566). The v1 change is then a documented limit, an
   example or test moved to a supported setup, or nothing, and the report names
   the owner's fix.
3. **That the mechanism runs on v1.** Confirm the trigger, hook or path the
   change relies on actually executes for a v1 PR before building on it. A
   `pull_request_target` workflow runs from the default branch, so one added on
   v1 never runs (#14254).

When the smallest useful change is none, or belongs to another component, open
no PR: report what the user sees today, the owner, and why no v1 change is
proportionate. While repairing a PR, keep to that scope; a finding that needs
more than the issue's smallest change goes in the report, not the diff. A PR
closed as superseded (#13758) is normal overlap, not an approach lesson.

## Implement at the owner

The SDK owns validated intent, graph compilation, locks and recovery; OpenTofu
owns graph execution/state; providers own resource transitions and remote
observations. OpenShell owns isolation/sandbox operations, Fabric owns native
agent mapping/execution/health, and the inference runtime owns preparation,
serving, capacity protection and shutdown. Use current design docs for exact
boundaries rather than maintaining a competing orchestrator or agent schema.

Preserve incomplete observations as errors, established identities after
partial success, retained data/credentials, and pending-creation evidence.
Plan must not mutate runtime resources. Ordinary apply cannot silently discard
stateful sandbox data. Explicit inference is separate from readiness. Keep
unsupported health distinct from healthy or confirmed absent.

Follow v1's failing-behavioral-test-first requirement. Native code/tooling/tests
are Rust under current AGENTS.md; follow existing image workload and CI-helper
owners rather than applying an invented repository-wide language migration.
Use pinned toolchain/lockfile inputs and matched bundle/schema/provider/images.

## Validate and follow delivery

Run focused behavioral checks, then `cargo ci` before pushing. It covers native
formatting, lint, tests/doctests, generated schema, bundle, and actual bundle
lifecycle; cargo test alone is insufficient. Load v1's build/testing guides
for exact prerequisites and steps. Image, docs, dependency, live Docker/kind,
Brev and GPU checks are separate lanes selected by the changed boundary.
Use only explicitly owned authorized live resources. Do not dispatch expensive
qualification, publish packages/images, or change host packages/drivers/kernel
settings without the applicable authorization.

Prepare/update one PR to v1 with a Conventional Commits title and a concise
failure, decision and actual validation description. Never force-push, including
force-with-lease suggested by a generic recovery prompt. Preserve remote work
and use permitted ancestry-preserving synchronization when necessary. Discover
current signing requirements; do not assume main's examples apply or waive an
actual gate. Merge, deploy and release authority remain separate.

Own the agreed review/gate follow-up. Refresh head/base, branch rules, newest CI
attempts, human/bot findings, draft state and applicable platform evidence.
After a push, earlier head evidence is stale. Repair valid contributor-owned
failures, use bounded retries, and continue other already-authorized work when
one stream is blocked. Status/diagnosis alone stays read-only.

## Readiness categories

Build the current Warp Speed matrix with these branch-owned categories, refining
them from live policy: scope/overlap, native checks by platform, image checks by
architecture, dependency policy and applicable helper checks, documentation
validation, changed-boundary live qualification, exact-head review/findings,
publication/signatures/base/mergeability, and draft state. A conditional or
unconfigured job is not automatically a required gate. The bootstrap snapshot
is not the effective ruleset; discover actual requirements for each PR.

Append the shared universal tail, including RFR, RFM, Overall Status and Next
Action Item, and validate using Warp Speed's current output contract. RFR is not
approval or merge. A passing job does not erase findings; a worker exit does
not prove contribution delivery.

## Invocation

Use `Warp Speed status nemoclaw-v1`, `Warp Speed repair nemoclaw-v1`,
`Warp Speed launch nemoclaw-v1 next`, `Warp Speed learn nemoclaw-v1`, or
`Warp Speed train nemoclaw-v1` in chat. Goal and Autopilot with a v1 PR URL route
here after base verification. Preserve each command's canonical scope and the
user's existing authorization; do not execute examples while reading this file.
