# Delivery command execution

Load this reference for `Starfighter autopilot`, `Starfighter goal`, or `Starfighter chain`.
Use the current agent and its tools for real work. Do not launch a second paid
model runtime just to implement a chat command. If the host has no repository
access, state that limitation; do not pretend execution started.

## Resolve and prepare

1. Resolve the explicit PR URL or project using the main skill's routing rules.
   A project targets its authored open PRs; enumerate that scope. Respect paused,
   untracked and repair-only projects. None of these modes implicitly starts Launch.
2. Read the project adapter, live repository instructions and shared PR review
   protocol. Use the project's review skill when present plus the shared default.
3. Fetch current PR heads, reviews, CI attempts and merge gates. Work in an isolated
   checkout; preserve unrelated edits. Record the target PR and exact head before
   running tools. Verify available credentials without printing secrets.
4. Create the task plan and use the existing `maintain` graph for each PR when
   available. Keep separate graph state per PR. The graph does not grant merge
   authority or automatically enforce dependencies between different PRs.

## Review and Repair loop

For `goal`, establish one persistent goal per selected PR and use its project's
readiness matrix as the completion contract. Review the current diff and
surrounding behavior; capture actionable findings with source locations and
evidence. Repair contributor-owned issues, run appropriate tests, and re-review
the resulting revision. Repeat through newly surfaced findings and failed
checks. Every code change invalidates earlier review/check evidence. When local
review is clear, push within existing user authorization and project publication
rules, then inspect CI for that exact remote head. CI failure feeds back into
Repair; re-review the repair and collect fresh exact-head evidence before
advancing. Repair in evidence-based batches: diagnose each failure from
its exact-head log, report or finding, reproduce the ones this PR caused
locally, fix related causes together and push once per batch, so validation
does not restart for each partial fix.

Keep `repair` distinct: it is one bounded pass through current findings, not a
promise to continue across feedback cycles until RFR. `goal` continues across
turns/context continuations as an active goal; a completed one-shot delegate or
an ended turn is not completion and must not require the user to reissue the
same request. The goal is persistent, not a continuously running process: work
executes during active agent turns or explicitly configured automations only.
Do not claim that an agent, poller, or other worker is running between turns
unless a live execution handle confirms it.

For a draft, satisfy the project's draft-exit matrix before promoting it. After
promotion, read back the new PR state/head and continue through all applicable
post-promotion stations, including workflows that were intentionally deferred
while draft, review bots and findings, required E2E, signatures and mergeability.
RFR is reached only when the project's complete readiness matrix says the
current exact head is actionable for human review. RFR is not human approval,
merge readiness, or permission to merge. Stop Goal at verified RFR, or when a
specific external/user-owned gate is the only remaining work and has a named
owner and evidence. Continue any independent selected PR that is not blocked.

Do not call an old review, skipped workflow, pending authorization, or an empty
check list “all clear.” Maintainer review, `/ok-to-test`, CLA, merge holds and
branch protection remain distinct gates. Follow the shared readiness receipt
contract. Record actual stages and timestamps, not animation progress.

Stop when the requested outcome is verified or a user-owned/external gate is
the only remaining work. A repeated failure with no new evidence is not itself
permission to spin: inspect its primary logs, try another safe in-scope remedy
or supported bounded retry when policy allows, and identify the exact next
owner if no authorized action remains. Do not launch duplicate jobs while a
specific required check is queued/running; wait/poll that live handle, then
continue the loop. Keep the goal active across turns and resume from its durable
plan/evidence after interruptions. A scheduled automation is needed only for
unattended time-based monitoring after the RFR goal is otherwise complete; it
is not a substitute for continuing an explicitly requested Goal.

## Mode-specific completion

**Autopilot:** own each available contributor action through the loop above.
If the user explicitly authorized landing, verify the latest head, required
checks, reviews, permissions, and repository merge rules immediately before
using the supported merge queue or merge operation. Revalidate if the head
changed. Without merge authority, stop at a verified handoff; do not infer
permission from the command name. External holds mean Blocked, not Landed.

**Goal:** the current coding agent owns the selected PR's goal: fix the issue it
exists for, and turn every station the project runs (CI, images, PR Advisor,
CodeRabbit, E2E and any other check, in the project's order) green on one exact
head. When a station fails, analyze its failure, logs and the code it points at,
and batch every fix into one repair, one commit and one push. A failure that
comes back is analyzed and fixed again; repetition is never a reason to stop or
hand back. Stop at verified human-review readiness, or when only a verified
authority or access boundary with a named next owner remains.
Integrate new user/reviewer feedback into the same goal. Do not auto-merge, stop
after a single pass, or ask the user to restart routine iterations. After RFR,
hand off to the human reviewer; do not wait for approval unless approval was
explicitly part of the requested goal.

**Chain:** resolve explicit parent/base dependencies from supplied PRs and their
branches. Require a declared chain if dependencies are ambiguous; do not assume
all project PRs form a chain. Reject cycles before edits. Process parents before
children. After a parent repair, rebase/update descendants only within granted
branch-write authority, preserving other contributors' commits, then review and
validate their new heads. After an authorized parent merge, verify the resulting
base before continuing. A blocked parent blocks dependent landing; report each
layer independently. Never merge the whole chain because one layer is green.

Celebrate only after GitHub confirms a new merged transition. For Chain,
celebrate full completion only when every requested layer is confirmed merged.
A check success, locally clear review, or queued merge is not a merge event.
