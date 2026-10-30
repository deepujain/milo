# PR lifecycle and evidence

Use this reference during PR Repair, publication follow-up, and readiness
reporting. The project adapter and current upstream policy own the actual gates,
tools, retry permissions, and publication method. Do not export NemoClaw's draft,
Advisor, signing, or E2E requirements to other repositories.

## Separate state from readiness

Track GitHub state (`OPEN`, `CLOSED`, `MERGED`), draft mode, review decisions,
and Project fields separately. A draft PR is already open. Non-draft does not
prove that automated evaluation is complete; approval does not authorize merge.

For repositories that use drafts, evaluate two boundaries:

1. **Draft exit:** complete the project's pre-promotion checks and scheduled
   reviews on a stable candidate, and disposition findings. Do not wait for a
   tool that intentionally runs only after promotion unless policy requires a
   supported manual review first. A skipped review is not a clean review.
2. **Human-review readiness:** after authorized promotion, read back draft mode
   and head identity, discover newly triggered automation, and complete every
   applicable handoff prerequisite. During this interval report
   `non-draft / automation pending`, not `ready for human review`.

These are evidence boundaries, not additional native GitHub states. Some
projects permit direct non-draft publication or discourage drafts. Use their
policy without inventing a mandatory draft stage. A review request, assignment,
or Project-field mutation needs its own existing task authority and repository
permission; readiness alone supplies neither.

## Discover and classify the evidence

Read workflow triggers, paths, conditions, bot configuration, effective branch
rules, and current review instructions. Account for hosted CI, security and
governance checks, documentation, images, review bots, separate `workflow_run`
evaluators, and conditional/manual E2E. Include external qualification or trust
gates when relevant. Only require the tools that apply to this project and PR.

For each applicable gate retain its run/review link, evaluated head and relevant
base, terminal result, finding dispositions, and next owner. Distinguish pending,
failed, skipped, missing, stale, and unavailable from success. Mark a conditional
lane N/A only with evidence that its condition is false. A recommendation to run
E2E, a dispatch receipt, or a successful reviewer job is not a passing E2E result
or proof of no review findings. Required check failures are not waived by a prose
disposition.

Wait for scheduled evaluation on an unchanged candidate before batching repairs
when project policy requires it. Repair valid in-scope candidate defects;
document false positives, duplicates, inherited failures, or advisory findings
with evidence. Route ambiguous scope and maintainer-owned decisions to their
owner. Retry only under project policy and existing authority, with a finite
budget; a pending job is not a reason to restart it. Do not use empty commits to
bypass a rerun decision or a runner trust gate. Choose between a code change,
a targeted rerun, an upstream rerun and substitute evidence with the
[check-cycle economy](check-cycle.md).

An external-failure exception is evidence, not optimism. Apply one only when
current project policy or explicit maintainer direction permits it and primary
evidence binds the conclusion to the unchanged candidate. Useful proof includes
a candidate-specific lane passing while unrelated lanes fail, the same failure
reproducing on the relevant base or current default branch, or primary logs
showing that the failed job never exercises the changed boundary. Record the
failed run, the comparison evidence, the unaffected candidate behavior, and the
next owner. Keep the gate's raw result failed; report the accepted exception
separately and never describe the full suite as green.

Treat API quota and rate limits as bounded recovery state. Stop repeated polling
after the first authoritative quota response, retain the exact heads and run
identifiers already collected, and resume after the stated reset or a verified
access change. Batch independent reads when the provider supports it, but
re-read every mutation target and final delivery fact after access returns.

## Resolve workflow gates before escalating

An `action_required` result or “maintainer approval” banner is a gate to
investigate, not proof that someone else must act. During authorized execution:

1. Verify the current PR head, exact run, event, workflow purpose, and the
   authenticated account's effective repository permissions in the same tool
   environment. Read the platform's actual reason; do not infer a fork policy
   or missing access from the banner alone.
2. When existing task authority covers routine PR CI and the account can approve
   that run, use the supported approval operation without asking the user again.
   Approving workflow execution is distinct from submitting an approving code
   review, waiving a check, merging, deployment, or live-provider qualification.
   Those actions retain their own boundaries. Access alone does not grant scope.
3. Read back the run state. If an approval reports “not waiting” or the head
   moved, reconcile once against current state before deciding the action failed.
   Do not restart a run that is already queued or running, approve superseded
   runs, or retry an unchanged denial repeatedly.
4. Escalate only the remaining concrete requirement: missing permission,
   unavailable supported approval mechanism, separate human-only authorization,
   or unapproved environment/resources. Record the exact evidence and next owner.

Before marking a goal blocked, check this gate against available authority and
all independent workstreams. Report saved goal state, live agent/process state,
and hosted CI state separately.
A goal-control limitation does not stop work independently authorized by the
current request; status or diagnosis requests still do not authorize a restart.

## Preserve the candidate and publication contract

A new commit requires fresh applicable evaluation. Refresh relevant base evidence
without assuming every advance requires a rebase. A behind count is not a
conflict or a universal failure. Integrate the actual target branch only when
policy, a conflict, a dependency, or the requested final gate requires it.
Respect the project's frequency limit and history-preservation rules.

Check effective up-to-date requirements and workflow concurrency before changing
the head during evaluation. A new run may cancel its predecessor. Keep prior
passing results as historical evidence, but do not count them as validation of
the replacement commit. Similarly, an outstanding `CHANGES_REQUESTED` review
does not prove its code finding remains unfixed: verify the finding separately
and report published repair, current validation, and human re-review distinctly.

Before a push, preserve concurrent remote changes and use the project's required
conditional-write and readback procedure. A lease protects a ref race; it does
not by itself authorize a history rewrite. Verify signatures/DCO only as the
repository requires them. Branch publication and PR creation are separate writes.

## Finish at the requested boundary

Human review, approval, authorized merge, post-merge validation, release, and QA
are distinct outcomes. Do not apply competing-PR comparator tiers to every PR,
or equate merged with released/QA complete. A changed head or invalidated base
evidence requires reassessment before claiming approval or merge readiness.

Closure can occur from draft or non-draft; record the verified reason and any
replacement. Reopening resumes evaluation. For an open PR, finish contributor
work or report the exact external decision and owner. Do not manufacture pushes,
review requests, merges, or releases merely to remove a pending state.

Keep maintainer-facing communication idempotent. Prefer one current top-level
product-and-evidence receipt per PR and edit it when the result changes rather
than appending a timeline of transient states. Reply to actionable inline
threads at their source. Before adding a review request or automation trigger,
read the existing requests and messages; never duplicate one. Remove an obsolete
bare trigger only when the task authorizes comment cleanup and the trigger no
longer carries useful evidence.
