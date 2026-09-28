# Delivery command execution

Load this reference for `pulsar autopilot`, `pulsar loop`, or `pulsar chain`.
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

Review the current diff and relevant surrounding code. Capture actionable
findings with locations and evidence. Repair contributor-owned issues, run
appropriate tests, and re-review the resulting revision. Repeat when new
findings remain. Every code change invalidates earlier review/check evidence.
When local review is clear, push within existing user authorization and project
publication rules, then inspect CI for that exact remote head. CI failure feeds
back into Repair; re-review the repair before checking CI again.

Do not call an old review, skipped workflow, pending authorization, or an empty
check list “all clear.” Maintainer review, `/ok-to-test`, CLA, merge holds and
branch protection remain distinct gates. Follow the shared readiness receipt
contract. Record actual stages and timestamps, not animation progress.

Stop when the requested outcome is verified, a user-owned or external gate
blocks progress, or two consecutive repair attempts make no progress on the
same failure. Report the attempted fixes and concrete blocker in the latter
case. Do not spin on unchanged feedback or repeatedly rerun CI. Wait for active
checks within the current task when practical; long-term monitoring requires
an explicitly requested schedule. Never claim to continue after the task ends.

## Mode-specific completion

**Autopilot:** own each available contributor action through the loop above.
If the user explicitly authorized landing, verify the latest head, required
checks, reviews, permissions, and repository merge rules immediately before
using the supported merge queue or merge operation. Revalidate if the head
changed. Without merge authority, stop at a verified handoff; do not infer
permission from the command name. External holds mean Blocked, not Landed.

**Loop:** the current coding agent performs reviews and repairs; integrate new
user or reviewer feedback into the same task. Complete when the current revision
has no remaining actionable findings and checks are verified, or report the
external blocker. Do not auto-merge. This mode is not a one-pass review and does
not ask the user to restart routine repair iterations.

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
