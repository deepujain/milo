---
name: nemoclaw-v1
description: Orchestrate contributions to NVIDIA/NemoClaw's v1 Rust and OpenTofu architecture, targeting v1 and following its live lifecycle, validation, and publication contracts. Use for explicit NemoClaw v1 work and PRs based on v1, not main/v0 work.
---

# NemoClaw v1 Contribution Adapter

Canonical repository: https://github.com/NVIDIA/NemoClaw
Target branch: `v1`
Starfighter discovery: branch project

This is a distinct branch project. The dashboard shows it as its own NemoClaw
v1 card, scoped to PRs whose base is `v1`; the NemoClaw card keeps PRs into the
default branch. A run started from this card is scoped to v1. Its Issues tab
lists issues labeled `v1`, its Review tab review requests on PRs into `v1`, and
its Receipts PRs merged into `v1`; the NemoClaw card leaves all three out.

Starfighter issue label: v1
Starfighter E2E checks: Lifecycle, Live / Docker, Live / Kind
Starfighter E2E selection: Rust desired-state / plan / Select checks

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

Read the live [starfighter entrypoint](../../starfighter/SKILL.md),
[command contract](../../references/commands.md), relevant playbook and
[contribution quality protocol](../../references/contribution-quality.md).
Use the current shared graph, receipts, output contract, and learning loop;
do not copy those instructions into this adapter.

Resolve `nemoclaw-v1` to this adapter. A PR URL belongs here only when its
current base is `v1`. Keep scope branch-specific for Repair, Goal, Status,
Learn, and issue selection. `v1` is the repository's default branch since the
cutover (issue #14794); Classic lives on `v0`, and `main` is a protected orphan
for install scripts that takes no PRs. Do not retarget an existing Classic PR or
modify v0 branches as part of a v1 command. Verify canonical remotes, base, head, and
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

Classic's (`v0`) contributor/maintainer skills may supply applicable workflow
meaning, but must not override v1's contracts. Do not import Classic's npm
commands, DCO or signing examples, CodeRabbit/Advisor gates, dist artifacts,
image publisher receipts, or v0 synchronization by assumption. Discover each from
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
vendor Starfighter inside the target checkout.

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
- **Plan-fit gate.** NemoClaw closes a PR when its linked issue is closed as
  not planned, however good the code is. Select only an open issue that is
  still in plan on v1: not deferred by a maintainer comment, not superseded by
  an accepted design change, and owned by a component v1 keeps. Every PR
  closes exactly one such issue; work with no linked issue, including a CI or
  tooling prerequisite, is not started without explicit maintainer direction.
- **Agreed-scope gate.** Do not start an issue that calls its split or approach
  a proposal still in review or asks for discussion before work. Do not start
  a sub-issue its assignee is delivering; search that assignee's open PRs for
  the same files first.

## Shape the change before writing it

Before writing code, record three things from current v1 evidence:

1. **Existing output.** Reproduce the failure or read the failing path. Quote
   the exact diagnostic, or describe the observed behavior if there is no message.
2. **Recovery decision.** Name the safe next action the current output fails
   to distinguish and what the user would do differently. If no safe next
   action changes, stop without a patch or PR and report why.
3. **Smallest fix at the owner.** Name the component that owns the failure and
   the smallest change that makes the right action clear. Use docs alone only
   if they close the recovery gap. If a dependency owns the code fix, report
   it rather than adding a v1 plan check or onboarding workaround.

Treat the issue's acceptance criteria as a scope ceiling, not a target.
Verify that any trigger, hook or path your fix relies on runs on v1;
`pull_request_target` uses the default branch's workflow. During repair,
report out-of-scope findings instead of widening the diff.

## Implement at the owner

The SDK owns validated intent, graph compilation, locks and recovery; OpenTofu
owns graph execution/state; providers own resource transitions and remote
observations. OpenShell owns isolation/sandbox operations, Fabric owns native
agent mapping/execution/health, and the inference runtime owns preparation,
serving, capacity protection and shutdown. Use current design docs for exact
boundaries rather than maintaining a competing orchestrator or agent schema.
Do not rebuild what the owner's tool already does: `tofu init` installs and
verifies providers against the lockfile, and `tofu validate` in the
integration layer checks graphs against provider schemas. A test that only
moves an already-caught failure earlier is not worth a large diff.

Preserve incomplete observations as errors, established identities after
partial success, retained data/credentials, and pending-creation evidence.
Plan must not mutate runtime resources. Ordinary apply cannot silently discard
stateful sandbox data. Explicit inference is separate from readiness. Keep
unsupported health distinct from healthy or confirmed absent.

Follow v1's failing-behavioral-test-first requirement. Native code/tooling/tests
are Rust under current AGENTS.md; follow existing image workload and CI-helper
owners rather than applying an invented repository-wide language migration.
Use pinned toolchain/lockfile inputs and matched bundle/schema/provider/images.

## Write Rust a reviewer approves on first read

Every v1 build, repair and feature round is Rust. Write the code a careful v1
reviewer would have written: correct at every boundary, minimal, idiomatic,
and obviously so. Read the surrounding module and its tests first and match
their idioms, naming, error style and comment density; consistency with the
crate beats a personal preference. The Rust systems design skill above holds
the deeper rationale. These rules are the v1 floor, and each comes from a
finding v1 review has already raised.

**Toolchain and lints are the floor.** Edition 2024, `rust-version` and
Cargo.lock are pinned; use only APIs that exist at the locked versions,
including the vendored crates under `crates/vendor`. `unsafe_code` is
forbidden. Clippy `all` is on: treat every warning as a failure. Do not add
`#[allow]`; when a lint is wrong for one item, put
`#[expect(lint, reason = "...")]` on the narrowest item, so the reason is
recorded and the suppression is flagged once it stops applying. Leave no
`dbg!`, `todo!`, `unimplemented!`, print debugging, commented-out code or
placeholder names. Add no dependency when the workspace already has one that
does the job; a needed one goes in `[workspace.dependencies]` with the
smallest feature set and its reason in the PR description.

**Model the domain in types.**

- Use newtypes for identities that must not mix: sandbox name, address, UID,
  digest. Use an enum for mutually exclusive states instead of booleans or
  optional fields that can contradict each other, and match it exhaustively,
  with no `_` arm on enums the workspace owns, so a new variant is a compile
  error at every decision.
- Parse at the boundary once: turn wire input into a validated type, make
  deserialization go through the same constructor (`#[serde(try_from = ...)]`),
  and keep the generated schema accepting exactly what the parser accepts.
- Keep fields private when direct mutation would bypass an invariant. Mark
  results that must be used with `#[must_use]`.
- Borrow what a function only reads (`&str`, `&[T]`, `&Path`); take ownership
  only of what it keeps. Do not add `clone()` to quiet the borrow checker
  before asking whether a borrow, a move or a restructure says it better. Use
  `Arc<Mutex<_>>` only for state that is truly shared and mutated concurrently.

**Errors carry the truth.**

- Library crates return `thiserror` enums whose variants are the outcomes a
  caller handles differently. Keep the cause with `#[source]` or `#[from]`, and
  add the operation and identity as context. Never flatten an error to a
  string partway up (`map_err(|e| e.to_string())`) and lose its chain.
- No `unwrap` or `expect` on anything that depends on input, the network, the
  filesystem or another process. `expect` is for invariants the code itself
  established, with a message that states the invariant. Tests may unwrap.
- A failed observation is not an observation of absence. Never turn an `Err`
  into `None`, an empty collection, `false` or a completed result. A read-back
  that hits an infrastructure error returns that error, not the last partial
  observation.
- After a remote mutation, failure can coexist with success: return the
  created identity and recovery evidence with the error. Keep retryable reads,
  rejected mutations and mutations with an unknown outcome distinct.
- User-facing text follows WRITING.md and claims only what was observed: "the
  rejected sandbox requests created nothing", not "no sandbox was created".
  Never render a secret through `Debug`, `Display`, an error chain, a
  subprocess argument or a log; give types that hold secrets a redacting
  `Debug`.

**Identity and state.**

- Match resources by their full identity (repository ID and branch, address
  and name, UID), never by one part of it. Cleanup, deduplication and "already
  exists" checks are where a partial key removes someone else's record.
- Key derived state to the inputs it came from. When an earlier answer such as
  the engine, runtime, harness or route changes, drop or recompute everything
  derived from it; an automatically accepted answer must not survive the user
  going back.
- History-shaped APIs (commit statuses, events, watch streams) return every
  record. Reduce to the latest per key before deciding anything.
- A retry of the same operation converges on the same result. Write files to a
  temporary file in the same directory with final permissions, then rename it
  into place, so no reader sees a half-written file.

**Async, processes and terminal input.**

- Give every await on a remote or child process a deadline, and know what has
  already happened if the future is dropped at that point. Never block a Tokio
  worker: use the async API or `spawn_blocking`. Hold no `std` mutex across an
  await.
- Own every spawned task and child process (`JoinSet`, `process-wrap` process
  groups) and define its shutdown. Use bounded channels with defined behavior
  when full or closed.
- In the TUI, input typed for one question is never applied to the next:
  drain or filter pending key events when the question changes, and keep
  resize events.
- Stream large bodies and archives with size limits instead of reading them
  whole.

**Shape.**

- Make the smallest change in the owning crate. Add no trait without a second
  implementation or a test seam that needs it, no generic for one concrete
  type, and no module for one function. Use an iterator chain or a loop,
  whichever reads more plainly.
- Each function does one thing at one level of abstraction; extract a helper
  when it names a concept, not to shorten lines. Comments state a constraint
  the code cannot show, never what the next line does.
- Do not refactor neighboring code in the same PR; report it instead.
- Back a performance claim with a measurement. CI wall-clock time is the cost
  v1 tracks, so a new serialized live test needs before-and-after lane timing.
  Measure each change separately: start with the smallest one that addresses
  the measured cause, and keep another only when its own timing shows a saving.
- When the diff passes a few hundred lines, stop and recheck the owner and the
  smallest change before going on.

**Tests prove behavior.**

- Write the failing behavioral test first, through the public operation (CLI,
  SDK call, provider RPC or `tofu test` scenario), and watch it fail for the
  right reason before fixing. Name tests for the behavior, for example
  `rejected_create_keeps_earlier_sandbox_record`.
- Cover the edge the defect lives on: partial failure, retry, going back,
  concurrent first use, cancellation, unknown values. Use deterministic fakes
  for transport, never sleeps for synchronization, and never a change-detector
  test that asserts on source text, workflow YAML or documentation wording.

**Self-review before committing.** Read the whole diff as the reviewer will.
For each changed function, answer what happens on every `Err`, on retry, on
cancellation, and after the user goes back, and check that each error message
claims only what was observed. Then run the validation below. Nothing new may
be suppressed to get a clean lint.

## Validate and follow delivery

Run focused behavioral checks; for operator guides, verify lifecycle and input
claims against the exact provider schema, maintained examples, and owning docs.
For destructive steps in those guides, check the plan without applying it.
Run `cargo ci` before pushing. It covers native formatting, lint, tests/doctests,
generated schema, bundle, and actual bundle lifecycle; cargo test alone is
insufficient. Load v1's build/testing guides for exact prerequisites and steps.
Image, docs, dependency, live Docker/kind, Brev and GPU checks are separate
lanes selected by the changed boundary.
Use only explicitly owned authorized live resources. Do not dispatch expensive
qualification, publish packages/images, or change host packages/drivers/kernel
settings without the applicable authorization.

Prepare/update one PR to v1 with a Conventional Commits title and a concise
failure, decision and actual validation description. Never force-push, including
force-with-lease suggested by a generic recovery prompt. Preserve remote work
and use permitted ancestry-preserving synchronization when necessary. Discover
current signing requirements; do not assume Classic's examples apply or waive an
actual gate. Merge, deploy and release authority remain separate.

Before any repair step, re-read every issue the PR closes. When one is closed
as not planned, or the PR closes no issue and has no explicit maintainer
direction, stop: no commits, reruns, review requests or comments. Report the PR
as `Issue not planned` (or `No linked issue`) with the issue URL as its Next
Action Item; the user decides whether to close it. A reopened issue or new
maintainer direction resumes repair.

Own the agreed review/gate follow-up. Refresh head/base, branch rules, newest CI
attempts, human/bot findings, draft state and applicable platform evidence.
After a push, earlier head evidence is stale. Repair valid contributor-owned
failures, use bounded retries, and continue other already-authorized work when
one stream is blocked. Status/diagnosis alone stays read-only.

## Readiness categories

Build the current Starfighter matrix with these branch-owned categories, refining
them from live policy: scope/overlap, native checks by platform, image checks by
architecture, dependency policy and applicable helper checks, documentation
validation, changed-boundary live qualification, exact-head review/findings,
publication/signatures/base/mergeability, and draft state. A conditional or
unconfigured job is not automatically a required gate. The bootstrap snapshot
is not the effective ruleset; discover actual requirements for each PR.

Append the shared universal tail, including RFR, RFM, Overall Status and Next
Action Item, and validate using Starfighter's current output contract. RFR is not
approval or merge. A passing job does not erase findings; a worker exit does
not prove contribution delivery.

## Invocation

Use `Starfighter status nemoclaw-v1`, `Starfighter repair nemoclaw-v1`,
`Starfighter launch nemoclaw-v1 next`, `Starfighter learn nemoclaw-v1`, or
`Starfighter train nemoclaw-v1` in chat. Goal and Autopilot with a v1 PR URL route
here after base verification. Preserve each command's canonical scope and the
user's existing authorization; do not execute examples while reading this file.
