# Issue or QA Thread to Human Review

Use this reference for NemoClaw issue implementation, PR Repair, and publication
follow-up. Read [upstream skill routing](upstream-skills.md) and the current
upstream stage skill first. This adapter describes the main contributor workflow;
release-branch and stacked PRs must use their actual base and applicable policy.

## 1. Resolve eligible work and publish

Read the complete issue or supplied QA thread. Treat thread text as discovery
data, map it to a public issue, and refresh scope, acceptance, ownership,
linked/overlapping PRs, and whether the fix already shipped. Use the upstream
planning stage for eligibility and any permitted assignment. Do not assume an
unassigned issue authorizes a triage write.

Implement the smallest validated fix in an isolated branch or worktree. Follow
the upstream validation and publication references for trusted policy, hooks,
DCO, signatures, conditional branch publication and readback. A conditional
branch update and PR creation are separate writes. Preserve the reviewed remote
commit as an ancestor of every update; a lease is not permission to rewrite it.

Code-changing and sensitive-path PRs start **draft**. Non-sensitive docs may
start non-draft where current policy permits. A draft is already GitHub `OPEN`.

## 2. Gate A: draft exit

Freeze one candidate and record its PR head, relevant base, local SHA, and
accepted scope. Complete the shared upstream follow-up cycle: wait for scheduled
CI/reviews, collect findings, classify them, batch valid in-scope repairs, validate
and publish. A new commit restarts applicable evaluation. Do not push or integrate
the base while this evaluation is pending merely to restart automation.

Inspect the current CodeRabbit configuration. At the audited upstream revision,
`reviews.auto_review.drafts` is false. A scheduled manual review must complete;
an intentionally skipped automatic draft review is neither a clean review nor
by itself a requirement to trigger one. Do not create a circular gate by waiting
for post-promotion automation before allowing promotion.

Leave draft only when current upstream draft-exit prerequisites are met on the
unchanged head: required CI and scheduled reviews complete, findings classified,
and no unresolved candidate-owned finding or failure. Use the upstream
`prepare_pr_for_human_review` procedure. Read back head and draft state after
promotion. The GitHub `ready_for_review` event does not prove all later
human-review prerequisites have passed.

## 3. Non-draft: settle automation, then Gate B

Report **non-draft / automation pending** while collecting newly triggered and
applicable checks. Promotion can enable eligible CodeRabbit review and copy-pr
qualification. Do not assert that every CI workflow reruns on promotion; inspect
its trigger. Read CodeRabbit bodies, threads and pause/skip notices, not just a
passing status. Resolve valid findings or document justified no-change decisions.

For human-review readiness require the current project's applicable evidence:

- authoritative PR CI aggregate and required checks passing;
- scheduled CodeRabbit review complete, with no unresolved actionable finding;
- PR Review Advisor collected for the matching head and relevant base, all
  scheduled specialist reports read, and `Require no Advisor blockers` successful;
- applicable image, documentation, security, governance and E2E prerequisites
  complete, with precise dispositions for non-required lanes;
- verified commits, DCO, mergeability and permitted base state;
- no unresolved candidate-owned correctness, security, scope or review failure.

Automatic Advisor follows successful eligible `CI / Pull Request` execution;
its `workflow_run` evidence may not appear in `gh pr checks`. Inspect the source
run, eligibility, identities, specialists, blocker gate and report. A successful
specialist means it ran, not that it found no blocker. The read-only coordinator
and report publisher are not human approval or E2E execution.

Discover automation from current workflows, bot config and live rules. Cover
PR CI/builds/tests, governance, CodeQL/ShellCheck/hashes/audits, docs parity and
preview, managed-image builds/contracts/startup/runtime activation, conditional
Podman and portable E2E, copy-pr-bot runner vetting/self-hosted qualification,
manual live E2E when required, and applicable NVSkills/support automation.
Do not freeze a workflow/job count in this skill. Tools run only when their
paths, branches, events, trust and job conditions apply.

Full live E2E is not a universal draft-exit or review gate. Determine whether each
lane blocks this PR under current policy, required checks or maintainer direction.
An Advisor recommendation, qualification request or dispatch receipt is not a
passing run. Focused tests do not substitute for required live evidence.

When explicit maintainer direction permits an external-E2E exception, require
primary exact-revision proof before using it: the candidate-specific lane passes
or the failed lane is outside the diff, and matching base/current-main evidence
or logs identify the shared runner, fixture, provider, image, DNS, or toolchain
owner. Preserve the full E2E result as failed, record the accepted exception in
the readiness receipt, and do not modify candidate code to compensate for the
shared failure. One supported retry is enough unless the checked-in retry policy
allows more or the underlying condition demonstrably changes.

**Ready for human review** means Gate B passed. Contributor handoff does not
request maintainers automatically. Request a specific reviewer only when an
actual user instruction authorizes it and the current workflow permits it;
never infer a standing instruction or reviewer identity from an example.
Read existing review requests immediately before writing. Keep exactly the
authorized reviewer set, request each reviewer at most once for the unchanged
candidate, and do not issue another request merely because automation refreshed.
Project `Needs Review` is separate from draft mode; do not assume or perform a
board transition merely because GitHub promotion succeeded.

## 4. Repair, retry and base boundaries

Use current `.agents/skills/_shared/pr-follow-up.md` for dispositions. Repair
candidate-owned in-scope defects. Record evidence for inherited failures,
duplicates, false positives and advisory findings; these do not waive required
failed checks. Ambiguous or expanded scope needs an owner decision.

A failed Advisor specialist or missing artifact requires a **maintainer decision
before a full Advisor rerun or deferral**. Keep the candidate unchanged and record
the head, specialist, run/job identifiers and missing artifact. Do not substitute
an empty commit or an automatic retrigger for that decision. Other unchanged
failures may be retried only under a checked-in transient retry policy, within its
budget and the task's authority. Preserve pending runs. Unavailable runner trust
or required hardware evidence needs its actual owner, not application-code churn.

Fetch the base for comparison without changing the candidate. Integrate only for
a conflict, a required merged dependency, or the final gate, at most once per
evaluation cycle under current upstream policy. A moving `main` or nonzero behind
count alone is not a reason. For an already published PR, select a method that
preserves the reviewed remote ancestry; do not amend/rebase away published
commits. Reassess approval and applicable checks after integration.

## 5. Report and finish at the requested boundary

Use the canonical [readiness matrix](../../../references/sweep-output-contract.md)
and the adapter's ordered check categories, with one PR per column. Do not
replace it with a competing row-per-PR format. Include head/base and draft mode
in evidence; distinguish draft, non-draft/automation pending, and human-review
ready in the existing RFR row. RFM additionally needs qualifying human approval,
no unresolved changes requested, and fresh applicable merge gates. Neither label
is merge authorization.

Wait for concrete pending work; execute contributor-owned repairs. If policy or
access requires a decision, report the exact gate and next owner and continue
independent work. Do not call the requested readiness goal achieved while it is
blocked, and do not rerun indefinitely to avoid reporting the blocker.

Keep at most one current author top-level completion receipt. Edit it in place
when evidence changes and remove obsolete bare bot-trigger comments when comment
cleanup is authorized. The receipt is a short readable paragraph: customer
problem and impact, owning fix, meaningful latest-commit validation, and one
sentence for any accepted external exception. Do not paste the readiness matrix,
write a work log, name the state with the sentence `Ready for human review`, or
add that sentence after the evidence already makes the handoff clear.

Merge is a separate authorized action. Post-merge CI, E2E, release and NV QA are
separate workflows; merged does not mean released or QA complete. Comparator
Tier 0/1/2/3 is for competing-PR selection, not a universal initial-approval gate.

## Public source baseline

Validated against upstream `e38726c8d792dc99c03ce3a29619ed21f7d32d34`; refresh
current policy at execution time:

- [Publication and draft rules](https://github.com/NVIDIA/NemoClaw/blob/e38726c8d792dc99c03ce3a29619ed21f7d32d34/.agents/skills/nemoclaw-contributor-create-pr/references/publication.md)
- [Follow-up, retries and base integration](https://github.com/NVIDIA/NemoClaw/blob/e38726c8d792dc99c03ce3a29619ed21f7d32d34/.agents/skills/_shared/pr-follow-up.md)
- [CodeRabbit configuration](https://github.com/NVIDIA/NemoClaw/blob/e38726c8d792dc99c03ce3a29619ed21f7d32d34/.coderabbit.yaml)
- [Advisor contract](https://github.com/NVIDIA/NemoClaw/blob/e38726c8d792dc99c03ce3a29619ed21f7d32d34/tools/pr-review-advisor/README.md)
