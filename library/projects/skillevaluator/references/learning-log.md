# SkillEvaluator learning log

## 2026-09-23 (18:30 PDT): #100's head was never check-green on its standing head - read rollups on every screen, not just at review events

Source: [PR #100](https://github.com/NVIDIA/SkillEvaluator/pull/100)
(mimran-khan, "fix: keep --no-llm negative cases off-skill", head
`c44add9`) - 4 failed runs on the standing head: Tests (Python 3.12),
Tests (Python 3.13), Tier 2 (macos-latest), Tier 2 (windows-latest),
all completed 2026-09-22T16:49-16:54Z.

Classification: process correction to the hourly re-screen discipline

Observation: the head was carried as "review-clean, awaiting merge" in
successive snapshots for 30+ hours. rng1995's APPROVED landed at
2026-09-22T16:48:20Z on the head, but the failed runs completed minutes
after (16:49-16:54Z) - so the head was never check-green after his
approval, and no hourly screen read the rollup in that window. This is the
concrete instance of the 2026-09-22 20:30 rule for #126: a recorded
"review-clean/awaiting merge" claim was evidence-incomplete because the
check state was never re-read live per head. The approval timing even
made the staleness worse - "approved, then CI finished failing" is not
"approved and green."

Adopted rule: on every hourly screen, read the live check rollup for each
watched PR's current head alongside reviews and heads; never carry an
"awaiting merge" characterization across runs without the rollup on the
exact head. Approval events do not refresh check evidence.

Next action: #100's failed-check state is now recorded with its head in
the queue policy; the #90 deferral stands, anchored to #100's disposition
- watch for author response to the failures or maintainer disposition.

## 2026-09-23 (17:30 PDT): #159 merged 3.5 hours after arrival; the self-claimed-on-arrival deferral closes at its terminal anchor

Source: [PR #159](https://github.com/NVIDIA/SkillEvaluator/pull/159)
(mosheabr, "docs: add docs/livestream/blog links to README") - merged by
chrisknvidia at 2026-09-24T00:27:46Z as `41e5469a`; final head `d471cda`
addressed chrisknvidia's 2026-09-23T21:43:38Z pre-merge change request
(Livestream banner kept; Blog/Docs links dropped from the proposed change;
README-only diff, 8+/8-).

Classification: queue-state change closing an adopted deferral

Observation: the area that the 14:30 PDT rule deferred as self-claimed-
on-arrival went from review-clean arrival (2026-09-23T20:56Z) to maintainer
pre-merge change request (21:43Z) to author revision (final head
`d471cda`) to merge (00:27Z) inside 3.5 hours. The deferral held at every
step: there was never an open issue to anchor an independent claim, and a
competing claim would have collided with an actively reviewed in-flight
PR from first minute to merge. The terminal anchor for this deferral was
always the PR's disposition, and the disposition is now reached - the docs
README livestream/blog-links area is permanently claimed/merged upstream,
not reopened.

Adopted rule: none new; the 14:30 PDT rule (screen out self-claimed-on-
arrival areas with no issue behind them and an approved in-flight PR, watch
its disposition) is confirmed end-to-end. A merge closes the deferred area
without changing any deferred issue's state.

Next action: none for this area; the hourly re-screen drops #159 from the
watchlist.

## 2026-09-23 (17:30 PDT): #140's author revision addresses the standing change request; deferral stands

Source: [PR #140](https://github.com/NVIDIA/SkillEvaluator/pull/140)
(kweinmeister, "feat(tier3): support Claude Code on Agent Platform and add
active preflight probe") - new head `9d1793c` pushed 2026-09-24T00:02:26Z
(was `3747f79`): "fix(harbor): address PR #140 review on ADC token refresh
overwrite and MCP runtime env propagation", 10 files changed
(provider_config.py, evals_spec.py, harbor adapter/local_agents/runner, 5
test files); 0 check runs on the new head yet; GraphQL reviewDecision
CHANGES_REQUESTED standing (rng1995's 2026-09-22T17:10:45Z request: ADC
lifetime concern reopened, two new config regressions).

Classification: branch activity reinforcing an existing deferral

Observation: the author is actively addressing the standing change request
in the third-party PR that overlaps the area under watch. Per the 10:30
PDT rule (anchor reporter/overlap deferrals to the overlapping PR's
disposition, never to a single review round), the deferral stands and is
reinforced - the area is inside active author + maintainer engagement,
not open for a competing claim.

Adopted rule: none new; existing disposition-anchored deferral applies.

Next action: keep watching #140's reviews, approval state, head, check
runs, and disposition in the hourly re-screen.

## 2026-09-23 (16:30 PDT): chrisknvidia's pre-merge change request on #159 confirms the self-claimed-on-arrival deferral

Source: [PR #159](https://github.com/NVIDIA/SkillEvaluator/pull/159)
(mosheabr, "docs: add docs/livestream/blog links to README", head
`a9ebe0f`, 17/17 check runs success, rng1995 APPROVED 2026-09-23T21:15:16Z
on the exact head, reviewDecision null) - chrisknvidia COMMENTED
2026-09-23T21:43:38Z: "The Blog and Docs link needs to be removed before we
merge."

Classification: review activity confirming an adopted rule

Observation: the 14:30 PDT rule deferred #159 as a self-claimed-on-arrival
community PR with no linked issue and no maintainer review yet. Within 70
minutes of its approval, the maintainer engaged with a pre-merge change
request on the area. A competing claim would now collide with an actively
reviewed in-flight PR, and there is still no open issue to anchor an
independent contribution. The deferral stands, reinforced.

Adopted rule: none new; the 14:30 PDT rule (screen out review-clean
community arrivals with no issue behind them and an approved in-flight PR)
is confirmed by immediate maintainer engagement. As with the #154 rule
confirmations, anchor the #159 deferral to the PR's disposition, not to
the resolution of this review round.

Next action: keep watching #159's author response, head, approval state,
and disposition in the hourly re-screen.

## 2026-09-23 (14:30 PDT): review-clean community PR #159 with no issue behind it is screened out, not claimed

Source: [PR #159](https://github.com/NVIDIA/SkillEvaluator/pull/159)
(mosheabr, "docs: add docs/livestream/blog links to README", created
2026-09-23T20:56:42Z, head `a9ebe0f`, non-draft, mergeable, body has no
"Fixes #" issue link) - 17/17 check runs success on the current head,
rng1995 APPROVED 2026-09-23T21:15:16Z on the exact head, chrisknvidia
COMMENTED 2026-09-23T21:07:40Z (informational, non-blocking), GraphQL
reviewDecision null.

Classification: replenishment candidate screening, new arrival

Observation: #159 arrived review-clean within ~20 minutes of opening: a
community member's docs-only README change with no linked issue, already
approved on its exact head and CI-green. It is a self-claimed area on
arrival — not maintainer self-claimed (like #156/#157) and not a
reporter-claimed issue area (like #154) — but the same collision logic
applies: a competing claim would collide with the author's approved
in-flight PR and add nothing issue-linked. The project skill's "narrow
and issue-linked" contract also rules it out independently: there is no
open issue this would close. Screening it out is the same deferral as the
01:30 self-claim rule, extended to review-clean non-maintainer arrivals.

Adopted rule: the self-claimed-on-arrival deferral covers review-clean
community PRs as well as maintainer and reporter claims: if the area has
no open issue behind it and an approved in-flight PR already claims it,
do not compete; watch its disposition.

Next action: watch #159's disposition hourly; a merge closes the area
without changing any deferred issue's state.

## 2026-09-23 (11:30 PDT): #154's third revision round confirms the disposition-anchored deferral rule

Sources: [PR #154](https://github.com/NVIDIA/SkillEvaluator/pull/154)
(mavericksea-ai, "fix(tier3): require invocation evidence for script
execution credit", "Fixes #153") - three mavericksea-ai COMMENTED replies
2026-09-23T17:42:53Z/17:45:55Z/17:46:32Z answering chrisknvidia's three new
[P2] findings from the 10:30 PDT re-review, then a new head `3154f12`
pushed at 2026-09-23T17:58:56Z (was `6084463`); 0 check runs on the new
head yet; reviewDecision remains blank.

Classification: review activity confirming an adopted rule

Observation: this is the third revision round on #154. Neither the first
round's "author addressed all findings" (2026-09-23T03:14Z) nor the
second round's "original five [P2] findings addressed" (17:09Z) ended
maintainer vetting: the 10:30 PDT re-review produced three NEW [P2]
findings, and the author is now answering those. The #153 deferral stands,
anchored to #154's disposition, exactly as the 10:30 entry predicted.

Adopted rule: none new; the 10:30 PDT rule (anchor a reporter's overlapping-
fix deferral to the overlapping PR's disposition, never to the resolution
of a single review round) is confirmed by a second consecutive round of
"addressed" followed by "new findings."

Next action: keep watching #154's reviews, approval state, head, and
disposition in the hourly re-screen.

## 2026-09-23 (11:30 PDT): new PR #158 adds a second overlapping PR in the #125 area; the deferral anchor moves to whichever closes the issue

Source: [PR #158](https://github.com/NVIDIA/SkillEvaluator/pull/158)
(efegokdemir, "fix: harden all CI workflow guards", "Fixes #125", head
`9799da8`, created 2026-09-23T17:57:22Z, non-draft, mergeable, 0 check
runs, 0 reviews, reviewDecision blank)

Classification: queue-state change adding an overlap to a deferred area

Observation: deferred issue #125 ("[BUG]: Workflow hardening guards only
cover two of the four workflows") now has two active overlapping PRs.
dberzan's #126 ("ci: cover every workflow with the hardening guards",
head `c6f80d7`, CHANGES_REQUESTED standing from chrisknvidia 2026-09-08,
rng1995 APPROVED the current head 2026-09-23T02:40:56Z) was the deferral
anchor. efegokdemir's new #158 claims the same area, "Fixes #125", by
extending hardening checks to every workflow (SHA pinning, checkout
credential checks, permissions, checkout/discount pinning gaps). A
competing claim from this contributor would now collide with two in-flight
PRs instead of one. The #125 deferral stands; its terminal event moved
from "#126's merge/disposition" to "whichever of #126 or #158 closes
#125." The newer PR's "Fixes #125" body does not supersede the earlier
anchor - neither has maintainer review yet, and #126 carries a standing
change request plus a current-head approval.

Adopted rule: when a deferred area gains a second active overlapping PR,
keep the deferral and move its terminal anchor from the single overlapping
PR to whichever overlapping PR's merge or disposition closes the issue;
watch both heads, reviews, and dispositions hourly.

Next action: hourly re-screen watches #126 and #158 for review activity,
approval, and disposition; a merge of either closes deferred issue #125.
#158 is new today - it also enters the candidate watchlist in its own
right (0 reviews, 0 checks) until its first maintainer engagement.

## 2026-09-23 (10:30 PDT): chrisknvidia's second-round re-review on #154 reinforces the #153 deferral

Source: [PR #154](https://github.com/NVIDIA/SkillEvaluator/pull/154)
(mavericksea-ai, "fix(tier3): require invocation evidence for script
execution credit", "Fixes #153", head `6084463`) - chrisknvidia COMMENTED
2026-09-23T17:09:00Z: the original five [P2] findings are addressed, but
three NEW [P2] inline findings remain in
`src/skillevaluator/tier3/eval_core/checks.py` (redirection-descriptor
adjacency, shell-payload stream consistency, loop-variable invalidation;
each is a regression from the prior revision's correct score), each with
the instruction to fix both the host checker and the bundled Harbor
verifier. reviewDecision remains blank.

Classification: review activity reinforcing an existing deferral

Observation: the reporter-authored overlapping fix is now in a second
revision round. The first review round's resolution ("author addressed all
findings", 2026-09-23T03:14Z) did not end maintainer vetting; the
maintainer re-verified and found three new regressions of the same class.
The #153 deferral stands and is expected to close only on #154's merge or
abandonment.

Adopted rule: keep a reporter's overlapping-fix deferral anchored to the
overlapping PR's disposition, never to the resolution of a single review
round; keep watching #154's reviews, approval state, and disposition in the
hourly re-screen, and do not treat "author addressed all findings" as a
merge signal.

## 2026-09-23 (05:30 PDT): #157 closed unmerged with no rationale; the self-claimed pair is fully disposed, but the area is not a claim slot

Sources: [PR #157](https://github.com/NVIDIA/SkillEvaluator/pull/157)
(rng1995, "fix(security): require SkillSpector 2.12.0 or newer", closed
unmerged 2026-09-23T11:57:01Z by its author, 0 reviews, 0 comments) and
[PR #156](https://github.com/NVIDIA/SkillEvaluator/pull/156)
(rng1995, closed unmerged 2026-09-23T10:22:16Z, 0 comments)

Classification: queue-state change releasing an existing deferral

Observation: the maintainer closed both SkillSpector version-floor PRs
himself, with no comments and no reviews on #157, ~28 minutes after
consolidating them (#157 ready-for-review at 10:19:06Z, #156 closed at
10:22:16Z, #157 closed at 11:57:01Z). The self-claimed deferral anchored to
#157's disposition is released — there is no live claimant. But the closure
carried no rationale, so the version-floor area is not a qualified replenish
slot: claiming a maintainer-abandoned area without knowing whether the idea
was rejected, deferred, or superseded risks colliding with an unstated
maintainer decision. A claim slot needs either a stated rationale, a follow-up
issue, or the maintainer narrowing rather than dropping the area.

Adopted rule: a self-claimed pair that closes unmerged without rationale
releases the deferral but does not open a claim slot; watch the area for a
follow-up issue or stated rationale before screening it as a candidate.

Next action: hourly re-screen watches for any follow-up issue or rationale
in the SkillSpector-version-floor area; none exists as of 2026-09-23T12:33Z.

## 2026-09-23 (03:30 PDT): #156 closed unmerged in favor of #157; the self-claimed-area deferral follows the surviving PR

Sources: [PR #156](https://github.com/NVIDIA/SkillEvaluator/pull/156)
(rng1995, "Require SkillSpector 2.12.0 or newer", closed unmerged
2026-09-23T10:22:16Z, 0 comments) and
[PR #157](https://github.com/NVIDIA/SkillEvaluator/pull/157)
(rng1995, draft -> ready-for-review 2026-09-23T10:19:06Z, head `c4c7151`,
17/17 check runs success, 0 reviews)

Classification: queue-state change refining an existing deferral

Observation: the maintainer opened the SkillSpector version-floor area as a
pair — #156 non-draft and #157 draft — 26.5 hours ago, then consolidated it:
#157 flipped to ready-for-review and #156 was closed unmerged three minutes
later with no comments. The area remains self-claimed (the competing-collision
reason from the 01:30 entry stands: a claim would collide with the reviewer's
own in-flight PR), but the deferral's anchor moved from "pending #156's
disposition" to "pending #157's disposition." The readiness signal on the
surviving PR (17/17 green on the exact current head, zero reviews) means the
area is now evaluation-ready upstream and could land quickly — worth watching
at hourly cadence since a merge closes it permanently, and since a version
floor for SkillSpector 2.12.0+ may create follow-up issues for Tier 1 scanners
in downstream workflows.

Adopted rule: when a self-claimed area arrives as paired draft + non-draft
PRs and one is closed, move the deferral anchor to the surviving PR; keep the
same deferral (no competing claim) but watch the survivor's disposition
hourly, including first-review and merge events, because consolidation often
precedes landing.

Next action: hourly re-screen watches #157 for first review, approval, and
disposition; a merge closes the SkillSpector-version-floor area permanently
and may surface follow-up issue candidates in Tier 1 scanning.

## 2026-09-23 (01:30 PDT): a new area that is maintainer-self-claimed on arrival is deferred pending disposition

Sources: [PR #156](https://github.com/NVIDIA/SkillEvaluator/pull/156) (rng1995,
"Require SkillSpector 2.12.0 or newer", non-draft, head `8bfdeb3`, 0 comments,
0 reviews) and [PR #157](https://github.com/NVIDIA/SkillEvaluator/pull/157)
(rng1995, DRAFT, head `c4c7151`), both created ~2026-09-23T08:01Z

Classification: queue-state change, new deferral pattern

Observation: rng1995 opened two overlapping PRs requiring SkillSpector 2.12.0+
as the minimum version for Tier 1 security scanning (older scans leave the
static or LLM stage INCOMPLETE with an upgrade command; version-boundary tests,
docs, changelog, legacy test reports updated). The area had no deferred issue
behind it and no prior screening — it arrived already claimed, by the
maintainer, with one of the two PRs ready for review. This extends the
existing self-claimed-area deferral (used for reporter-authored #154 in the
#153 area): a competing claim now would collide not only with an active PR but
with the reviewer's own in-flight PR, so the area is deferred pending #156's
disposition rather than evaluated as an open slot.

Adopted rule: when a maintainer opens a non-draft PR in an area with no open
issue, treat the area as self-claimed and defer it the same way as
reporter-claimed areas; watch for merge/disposition rather than screening it
as a candidate.

Next action: hourly re-screen watches #156/#157 for review, approval, and
disposition; a merge closes the SkillSpector-version-floor area permanently.

## 2026-09-22 (20:30 PDT): GraphQL reviewDecision is the authoritative review state; one reviewer's approval does not clear another's standing change request

Sources: GraphQL reviewDecision plus full review history on
[PR #126](https://github.com/NVIDIA/SkillEvaluator/pull/126)
(dberzan, "ci: cover every workflow with the hardening guards")

Classification: process correction to the hourly re-screen discipline

Observation: the 2026-09-22 10:30 PDT entry characterized #126 as "review-clean,
near merge" on the strength of rng1995's three review comments ("no remaining
substantive code blocker"). But GraphQL reviewDecision was CHANGES_REQUESTED
then and still is: chrisknvidia's 2026-09-08 CHANGES_REQUESTED (locked Fern
transitive lifecycle script + one more blocker) remains his recorded decision.
At 2026-09-23T02:40:56Z rng1995 APPROVED the new head `c6f80d7d` and all 17
checks are green on it, yet the decision did not move — one reviewer's current-
head approval cannot clear another reviewer's standing change request. The
"review-clean" claim in the 10:30 entry was evidence-incomplete.

Adopted rule: the hourly re-screen records each watched overlap PR's GraphQL
reviewDecision as the authoritative review state alongside individual reviewer
actions. A PR is review-clean only when reviewDecision is APPROVED (or null
with no blocking reviews), never from one reviewer's comments alone. When a
reviewDecision of CHANGES_REQUESTED persists across heads, name the blocking
reviewer and their last change-request date in the snapshot.

Next action: continue watching #126 for chrisknvidia's disposition of his
standing request or dismissal; its merge closes deferred issue #125.

## 2026-09-22 (19:30 PDT): chrisknvidia reviewed #154 with five [P2] scoring-regression findings; #153 deferral reinforced again

Source: [PR #154](https://github.com/NVIDIA/SkillEvaluator/pull/154)
(mavericksea-ai, "fix(tier3): require invocation evidence for script execution
credit", "Fixes #153") — live state 2026-09-23T01:55:19Z: ready-for-review,
head `6ba1071` unchanged, 0 issue comments, all 17 check runs green; a
summary COMMENTED review plus five inline [P2] comments from chrisknvidia
(partial credit without a script reference; shell option parsing at the
script operand; input redirections; invocations inside control structures;
versioned interpreter names — all in `src/skillevaluator/tier3/eval_core/checks.py`),
asking that the script-execution scoring regressions be addressed in both
the host checker and the bundled Harbor verifier.

Classification: review activity reinforcing an existing deferral

Observation: the overlapping fix PR for deferred issue #153 is now under
active maintainer review with requested revisions. A competing claim in the
#153 area would collide not just with the reporter-authored PR but with an
in-flight maintainer review of it. Green CI (17/17 on the head) did not
prevent maintainer-found behavioral regressions — head-green remains a
necessary, not sufficient, signal when reviewing overlap PRs. The five inline
findings are all on the reporter's new tier-3 invocation-evidence parser,
the same area as #149/#151, which keeps the whole invocation-evidence cluster
inside active third-party + maintainer engagement.

Adopted rule: none new; the existing hourly re-screen discipline applies,
scoped to #154's author response, head movement, approval state, and
disposition.

Next action: watch #154 for author fixes (new head) and chrisknvidia's
re-review; a merge closes the #153 area permanently.

## 2026-09-22 (14:30 PDT): #154 flipped back to ready-for-review with a new head, 20 minutes after going draft

Source: [PR #154](https://github.com/NVIDIA/SkillEvaluator/pull/154)
(mavericksea-ai, "fix(tier3): require invocation evidence for script execution
credit", "Fixes #153") — live state 2026-09-22T21:32:34Z: ready-for-review,
head `6ba1071` (was draft `3b80c4d` at 20:27Z; commit 2026-09-22T20:47Z),
0 comments, 0 reviews.

Classification: queue-state change reinforcing an existing deferral

Observation: the reporter-authored fix PR for deferred issue #153 was recorded
as draft at the 13:30 PDT run and returned to ready-for-review with a new
head within ~16 minutes. An overlapping claim from this contributor would now
collide with an actively advancing, review-bound author-owned PR in the exact
issue area. The #153 deferral stands, reinforced again. The draft flag and
head must be re-read live together on every screen — the flag alone is
stale within an hour.

Adopted rule: none new; the existing hourly re-screen discipline (re-read live
draft flag + head on watched overlap PRs) covers this cadence.

Next action: watch #154 for maintainer review and disposition; a merge closes
the #153 area permanently.

## 2026-09-22 (13:30 PDT): #154 moved to draft with new head; #153 deferral reinforced

Source: [PR #154](https://github.com/NVIDIA/SkillEvaluator/pull/154)
(mavericksea-ai, "fix(tier3): require invocation evidence for script execution
credit", "Fixes #153") — live state 2026-09-22T20:27:23Z: draft, head
`3b80c4d` (was non-draft `32ec37f` at 19:24:38Z), 0 comments, 0 reviews.

Classification: queue-state change reinforcing an existing deferral

Observation: the reporter-authored fix PR for deferred issue #153 iterated to
a new head and flipped to draft — active self-claimed work now in progress,
not ready for evaluation. The #153 deferral stands, reinforced: a competing
claim would collide with an actively iterating author-owned PR in the exact
issue area. Draft flags on watched overlap PRs were re-read live this run
(per the 2026-09-21 23:30 rule); all other watched PRs unchanged.

Adopted rule: none new; the existing hourly re-screen discipline applies,
scoped to #154's head, draft flag, reviews, and disposition.

Next action: watch #154 for the return to ready-for-review and any maintainer
review; a merge closes the #153 area permanently.

## 2026-09-22 (10:30 PDT): rng1995 review batch hits seven PRs; two overlap PRs now review-clean

Sources: GraphQL review history on
[PR #100](https://github.com/NVIDIA/SkillEvaluator/pull/100),
[#119](https://github.com/NVIDIA/SkillEvaluator/pull/119),
[#126](https://github.com/NVIDIA/SkillEvaluator/pull/126),
[#140](https://github.com/NVIDIA/SkillEvaluator/pull/140),
[#145](https://github.com/NVIDIA/SkillEvaluator/pull/145),
[#151](https://github.com/NVIDIA/SkillEvaluator/pull/151),
[#152](https://github.com/NVIDIA/SkillEvaluator/pull/152)

Classification: review activity moving overlap-PR dispositions toward merge

Observation: between 2026-09-22T16:48Z and 17:10Z rng1995 reviewed seven open
PRs in one batch. #100 (mimran-khan, "fix: keep --no-llm negative cases
off-skill", overlaps deferred issue #90) was APPROVED on its current head
`c44add9` at 16:48:20Z — the second approval on record (2026-09-17 approval
predates it). #126 (dberzan, "ci: cover every workflow with the hardening
guards", overlaps deferred issue #125) received three review comments at
17:10:37-42Z after rng1995 re-verified the full change: both remaining
threads resolved, "no remaining substantive code blocker". Both overlap PRs
are now review-clean, so the #90 and #125 deferred areas are expected to close
permanently on merge — watch for the merge event rather than re-screening
those issues. First maintainer reviews landed on #151 (CHANGES_REQUESTED
17:09:35Z: boolean verdict/reporting inconsistent, successful command output
can receive the new zero penalty; asked to cover both host checker and
bundled verifier) and #152 (CHANGES_REQUESTED 17:09:30Z: gateway model
default not preserved in supported cloud environments). The #151 review is the
maintainer design engagement that #149's reporter requested — it is happening
on the overlapping third-party PR, so #149's deferral stands, reinforced.
#140 (kweinmeister) CHANGES_REQUESTED 17:10:45Z (ADC lifetime concern
reopened, two new config regressions); #145 (kweinmeister) CHANGES_REQUESTED
17:09:33Z (SDK retries multiply the budget; HTTP 400/422 permanently disable
structured output); #119 (overlaps #118): rng1995 asked mimran-khan at
16:49:20Z to address the remaining review comments so it can merge.

Adopted rule: when a watched overlap PR reaches review-clean or is approved
on its current head, treat its merge as the likely terminal event for the
deferred area: keep watching only for the merge/disposition event, and stop
re-screening that deferred issue from scratch after the merge. Conversely, a
first maintainer review on a previously unreviewed overlap PR (#151, #152) is
a disposition signal to record — it means the underlying issue's fix is being
evaluated upstream, not that the issue is open for a competing claim.

Next action: hourly re-screen continues to watch #100/#126 for merge,
#151/#152/#140/#145/#119 for author responses and approval state.

## 2026-09-21 (23:30 PDT): #152 marked ready for review; #42 area narrows toward the maintainer

Source: [PR #152](https://github.com/NVIDIA/SkillEvaluator/pull/152) timeline
(chrisknvidia, "feat(cli): simplify tier workflows and improve evaluation
feedback", head 05bb3b9, ready_for_review event 2026-09-22T03:34:39Z, 0
comments, 0 reviews)

Classification: queue-state change reinforcing an existing deferral

Observation: the maintainer's large tier-CLI rework left draft and is now
ready for review. The draft-to-ready transition at 2026-09-22T03:34:39Z was
missed by the 21:30 and 22:30 PDT runs, which compared heads, comment counts,
and reviews only and carried the 20:30 run's "draft" record forward. Issue
#42 ("ux: add consolidated Tier 1 scanner preflight and guided bootstrap",
deferred on rookepoole's 2026-08-20 unreleased claim) is now deferred against
a maintainer-authored, ready-for-review rework of the same tier-CLI UX area
rather than a draft. If #152 merges, the #42 area is effectively owned by the
maintainer and the deferral becomes permanent.

Adopted rule: the hourly re-screen must re-read the live `draft` flag on
watched overlap PRs (#152, and #151 stays non-draft), not just head/comment/
review deltas; a draft-to-ready transition is a disposition change to record
and surface.

Next action: watch #152 for maintainer review/approval and disposition; a
merge closes the #42 area for good and the deferred candidate list shrinks by
one.

## 2026-09-21 (17:30 PDT): new maintainer draft PR #152 in the tier-CLI UX area

Source: [PR #152](https://github.com/NVIDIA/SkillEvaluator/pull/152)
(chrisknvidia, draft, "feat(cli): simplify tier workflows and improve
evaluation feedback", created 2026-09-21T23:50:51Z, head 61a69da, 73 files,
+5191/-978, 0 comments, 0 reviews)

Classification: queue-state change reinforcing an existing deferral

Observation: the maintainer opened a large draft reworking tier CLI
workflows (`tier1/tier2/tier3 PATH` commands, `validate` selecting all three
tiers, provider-setup and diagnostics improvements). It thematically overlaps
the tier-1 CLI UX area of issue #42 ("ux: add consolidated Tier 1 scanner
preflight and guided bootstrap"), which is already deferred on an unreleased
claim (rookepoole, 2026-08-20). The deferral stands: #152 is the maintainer's
own draft work, not a narrow contributor fix, and it does not accept or
resolve #42. The hourly re-screen should watch #152's disposition the same
way it watches #151's — a merge would narrow or close the #42 area for good.

Adopted rule: none new; the existing hourly re-screen discipline for deferred
issues applies, scoped to #152's reviews, approval state, and disposition.

## 2026-09-21 (09:30 PDT): issue #149 reporter validated the overlapping PR #151

Source: [PR #151](https://github.com/NVIDIA/SkillEvaluator/pull/151)
comment by mavericksea-ai (reporter of #149, assoc NONE),
2026-09-21T15:44:44Z: ran the original #149 reproduction against the fix
branch (99eced7) and main (5c73273) on Python 3.13 / Harbor 0.13.2 — the
failing `run.py` call (exit 1, no report) scored 1.0 / "All commands
succeeded on first attempt" on main and scores correctly on the branch.

Classification: review activity reinforcing an existing deferral

Observation: the reporter's first-hand validation that #151 fixes #149 turns
the overlap from "a third-party PR claims to address it" into
"reporter-confirmed to fix the reproduction." The deferral stands (active
overlapping PR, maintainer design decision never made, 0 reviews), but the
hourly re-screen should now also watch for maintainer review/approval on #151
as the signal that the underlying issue's fix is being accepted upstream.

Adopted rule: none new; the existing hourly re-screen discipline for deferred
issues applies, scoped to #151's reviews, approval state, and disposition.

## 2026-09-20 (23:35 PDT): issue #149 gained an overlapping third-party PR

Source: [PR #151](https://github.com/NVIDIA/SkillEvaluator/pull/151)
(priyadarshnisundararajan, "fix(tier3): score unrecovered command failures
instead of first-attempt clean", opened 2026-09-21T06:22:54Z, body opens
"Fixes #149.")

Classification: queue-state change reinforcing an existing deferral

Observation: #149 (deferred at 16:30 PDT because the reporter explicitly
requested a maintainer design decision first and offered to write the PR
themselves) now has an active overlapping PR from a third party. The
previously-recorded deferral reason stands and is now reinforced by active
overlap, so the hourly re-screen of #149 can be narrowed to watching #151's
disposition rather than re-evaluating the issue from scratch.

Adopted rule: none new; the existing hourly re-screen discipline for deferred
issues applies, scoped to #151's status.

## 2026-09-20 (16:30 PDT): new issue #150 screened and deferred

Source: [issue #150](https://github.com/NVIDIA/SkillEvaluator/issues/150)
([FEA]: Support Hermes as a Tier 3 agent with native NVIDIA Build routing,
chrisknvidia, opened 2026-09-20T22:54:14Z, 0 comments)

Classification: replenishment candidate screening, verified

Observation: maintainer-authored Tier 3 feature proposal requesting Hermes as an
explicit experimental agent with native NVIDIA Build routing
(`--provider nvidia`, `NVIDIA_API_KEY`, full catalog model ID). Screened out as
an eligible replenish slot because: (a) zero comments, no maintainer
response/acceptance discussion yet; (b) overlaps open PR #83 (chrisknvidia's
Harbor upgrade to 0.22.0), one of #150's two named resolution paths; (c) its
acceptance criteria require live `nv_build` execution with `NVIDIA_API_KEY`,
unavailable on this host (provider-secrets blocker); (d) experimental, broad
scope is not a narrow contributor fix.

Adopted rule: maintainer-authored feature proposals with no discussion and a
provider-secret-gated acceptance path are deferred, not claimed.

Next action: re-check #150 for maintainer discussion or a narrowing commit in
the hourly re-screen; if #83 lands, re-evaluate the overlap.

## 2026-09-20 (14:30 PDT): `gh` OAuth session restored; authenticated API works again

Source: this run's `gh auth status` + successful `gh api` calls to NVIDIA/SkillEvaluator

Classification: environment state change, verified

Observation: `gh` is back on the account-level OAuth session (`gho_`, scopes
`gist`/`read:org`/`repo`) and authenticated REST calls to NVIDIA/SkillEvaluator
succeed. The NVIDIA-enterprise classic-PAT lifetime 403 recorded at 20:36Z no
longer applies, and no token was swapped by this run. The earlier entry's
adoption rule (treat the enterprise 403 as an auth-mode change, not a repo
outage; public REST suffices for read evidence; never silently restore the
OAuth backup) remains the fallback, but this run confirms the access ladder's
authenticated path is healthy again. Do not infer how the session was restored;
record it and move on.

Adopted rule: when an enterprise token-policy 403 appears, keep the
unauthenticated public-REST fallback and re-check authenticated access at the
start of every run; when authenticated access recovers on its own, use it and
record the recovery.

Next action: re-check `gh` API access at the start of each run; flag to the user
if the enterprise 403 returns or if the session state changes again.

## 2026-09-20: NVIDIA enterprise blocks the saved classic PAT; public reads suffice

Source: this run's `gh` 403s (GraphQL and REST) against NVIDIA/SkillEvaluator

Classification: recurring environment constraint, verified transition

Observation: the classic PAT saved to `gh` ~13:30 PDT 2026-09-20 is rejected by
the NVIDIA enterprise ("forbids access via a personal access tokens (classic)
if the token's lifetime is greater than 366 days"). `gh auth status` still
shows {{you.github}} logged in, but every authenticated API call to this repository
403s. Per the skill's GitHub access ladder (step 5), this run completed all
read evidence (live authored queue, 13 open PRs, 12 open issues, blocker
freshness, new-issue screening) through unauthenticated public REST, which
fully covered repair and replenishment screening. No writes were required.

Adopted rule: for this project, treat a `gh` 403 citing the enterprise PAT
policy as an authentication-mode change, not a repository outage; fall back to
unauthenticated public REST for read evidence and record the exact denial in
the receipt. Do not silently restore the backed-up OAuth token
(`~/.config/gh/hosts.yml.bak`): that would undo the user's explicit "Save it"
instruction and lose the PAT's `workflow` scope. Authenticated writes (if ever
needed) require a compliant token: classic PAT with lifetime <= 366 days, or a
fine-grained PAT.

Next action: surface the PAT-lifetime block to the user; re-check `gh` API access
at the start of each run.

## 2026-09-20: #148 merged with zero review comments

Source: [PR #148](https://github.com/NVIDIA/SkillEvaluator/pull/148)
(merged 2026-09-20T19:25:28Z as `14d47f18`; linked issue #147 auto-closed)

Classification: delivery confirmation of existing contract

Observation: the PR shipped with zero review comments and 17/17 checks green
on the exact signed head, after the fork had 0 behind / 1 ahead with a clean
merge state. No maintainer re-merge of main onto the branch was needed this
time, so no `action_required` head-refresh cycle occurred.

Adopted rule: none new. This confirms the narrow-fix contribution contract
(fail closed, focused regression tests, changelog, DCO sign-off) and the
head-specific check discipline recorded on 2026-09-15: green checks were bound
to `561acc98` and never reused across heads.

Next action: after any merge, verify the authored-open queue count before
replenishing (this merge emptied the queue to 0/5).

## 2026-09-14 bootstrap scan

- Adopted: narrow fixes should fail closed at the owning boundary, include
  focused adversarial tests, and update the changelog when behavior is visible.
  Evidence: merged PRs
  [#129](https://github.com/NVIDIA/SkillEvaluator/pull/129),
  [#135](https://github.com/NVIDIA/SkillEvaluator/pull/135), and
  [#112](https://github.com/NVIDIA/SkillEvaluator/pull/112).
- Adopted: require issue/PR/path overlap screening before replenishment because
  the live queue contains several issue-to-active-PR pairs.
- Deferred: no durable lesson was inferred from closed-unmerged PRs #138, #113,
  or #67 because direct maintainer rationale was unavailable in the evidence.

Refresh after a maintainer review, merge, closure with direct rationale, or a
material change to contribution policy or architecture.

## 2026-09-15: hosted checks are head-specific

Source: [PR #142](https://github.com/NVIDIA/SkillEvaluator/pull/142) and
[PR #143](https://github.com/NVIDIA/SkillEvaluator/pull/143)

Classification: recurring pattern and verified workflow transition

Observation: after a maintainer approved the original fork heads, CI, Security,
and DCO passed on both PRs. The same maintainer later merged current `main` into
both contributor branches; GitHub created three new `action_required` workflow
runs per new head even though the merge commits were verified and 0 behind.

Adopted rule: preserve remote maintainer commits, bind every hosted-check claim
to the exact PR head SHA, and report a new head as approval-gated until its own
workflow runs are approved and pass.

Next action: every maintenance refresh compares the live head before reusing
prior CI evidence and avoids rewriting a maintainer-updated branch.

## 2026-09-16: validate types and pin security exceptions

Sources: maintainer review on
[PR #142](https://github.com/NVIDIA/SkillEvaluator/pull/142#discussion_r4022284690)
and
[PR #143](https://github.com/NVIDIA/SkillEvaluator/pull/143#discussion_r4022284892)

Classification: direct maintainer guidance

Observation: numeric bounds alone accepted booleans and could let floats or NaN
reach chunk-window logic. A set-of-states check also let an unexpected
`mcp_tool_poisoning` not-applicable result satisfy a documentation-only security
exception.

Adopted rules:

- Public integer configuration is validated by exact runtime type before bounds,
  with public-method regressions proving invalid values fail before providers run.
- Security-completeness exceptions are tied to the exact producer version,
  analyzer identities, reason codes, and zero-work accounting. All other required
  analyzers must complete, and future or unexpected evidence fails closed.

Next action: apply these checks when changing embedding window configuration or
SkillSpector completeness interpretation; do not generalize the pinned analyzer
contract to later SkillSpector versions without new evidence.

## 2026-09-16: readiness categories follow owning workflows

Sources: current `CI`, `Security`, and `DCO Check` workflow definitions on
upstream `main` at `d4bcb3f`, plus the exact-head PR #142 check rollup.

Classification: live repository reporting contract

Adopted rule: the SkillEvaluator readiness matrix reports three ordered
project-owned categories: CI, Security, and DCO. CI contains the platform,
Python, package, parser, and classifier jobs; Security contains its classifier,
Gitleaks, dependency review, and every CodeQL result; DCO contains the signed-off
commit check. The universal branch, review, RFR, RFM, overall, and next-action
rows remain shared.

Next action: refresh the adapter mapping whenever workflow or live check names
change instead of substituting a generic cross-project checklist.
