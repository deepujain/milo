# Reviewing a NemoClaw PR as a maintainer

Use this when Starfighter reviews someone else's NemoClaw PR on the user's behalf.
The user is a NemoClaw maintainer, so the maintainer review skills are the
review policy here, not just background reading. They still never authorize a
write the run does not allow: read-only unless posting is authorized, and never
labels, Project fields, merges or workflow approvals.

Read from the trusted default branch, never from the PR under review:
`AGENTS.md`, `.agents/skills/nemoclaw-skills-guide`,
`.agents/skills/nemoclaw-maintainer-security-code-review` with
`.agents/skills/_shared/security-rubric.md`, and the specialist skills they
route to (`nemoclaw-maintainer-e2e`, `nemoclaw-maintainer-classify-ci-failure`,
`nemoclaw-maintainer-audit-e2e-assertions`). They win over this file both
ways: where they are stricter, and where they decide that something is not a
gate.

Run every NemoClaw review with the run's standing review instructions
(NemoClaw PR review, `library/standing-instructions/nemoclaw-pr-review.md`).
A run started with standing instructions turned off uses the GitHub PR review
skill in `library/projects/nemoclaw/skills/github-pr-review/SKILL.md` instead.
Either one sets the
procedure (state, context, discussion, CI check runs, workflow runs, E2E, PR
Advisor, CodeRabbit, code trace, policy, inline anchors), the verdict rules and
the review body and inline comment format. NemoClaw's own skills above are its
policy step: they decide what is a gate and what applies. This file adds only
what Starfighter needs on top: reading the base, gate names, area mapping and the
finding states Starfighter tracks. In a Starfighter run the run's permissions replace the
skill's "post it" step, and its note about orchestration frameworks does not
apply because the user started the run.

## Read the PR's base first

NemoClaw has more than one branch line. `main` carries CodeRabbit, the PR
Review Advisor and the `CI / Pull Request` workflow. Other lines, such as `v1`
(the NemoClaw v1 rewrite), have their own ruleset and workflows and may run
neither CodeRabbit nor the Advisor. Take the gates from the PR's `baseRefName`:
read `repos/NVIDIA/NemoClaw/rules/branches/<base>` and the workflow and
`.coderabbit.yaml` files at `?ref=<base>`. A bot or workflow the base does not
configure is `not-applicable`, with "not used on <base>" as its detail. It is
never `pending` or `missing`, and it never blocks approval.

Check whether the user covers that line before writing a comment. When nobody
requested the user's review, the user is not assigned, and the PR targets a
line the user does not work on (the user does not work on `v1`), set
`outsideArea`. Still give the verdict and write the comment: Starfighter marks the
PR as needing no action, and the user decides whether to post.

## Gates, by name, on the reviewed head

Report each of these in `gates` with its state on the exact head SHA you
reviewed. A gate you did not read is `missing`, never `passed`.

1. **Mergeability and base.** No conflicts with the PR's base. Check that
   GitHub's `refs/pull/<n>/head` equals `headRefOid`; if not, CI is testing a
   stale commit. Being behind is not a code finding. When the base ruleset
   requires an up-to-date branch (`strict_required_status_checks_policy`),
   report it as merge readiness `update-branch`, and compare the new base
   commits with the PR's changed files: name any overlap, because those files
   need a re-check after the update.
2. **Commit signatures.** Every PR commit verified by GitHub's commit API.
   Local `%G?` is not evidence.
3. **CI by group.** Governance and DCO, Automation and routing, Documentation,
   Security scanning, Container images, E2E, Static checks, Build, Tests. Name
   any failing check. A check
   that never created a run (`action_required`) is not passed.
4. **PR Review Advisor** (when the base has `pr-review-advisor.yaml`). It
   publishes from a `workflow_run`, so
   `statusCheckRollup` can be green while Advisor failed. Find the latest
   `<!-- nemoclaw-pr-review-advisor -->` comment, confirm its evaluated commit
   equals the head, and read the run's `Require no Advisor blockers` job and
   its specialist findings. Evaluate E2E recommendations for applicability.
5. **Runs on ready for review.** Workflows that start on `ready_for_review`
   finished on this head.
6. **CodeRabbit** (when the base has a CodeRabbit config or CodeRabbit already
   reviewed this PR). A terminal review of this head, not paused. Read the main
   review body and inline comments; generic pre-merge warning rows are status
   signals, not findings. A green CodeRabbit status with a paused review is
   `paused`, not `passed`.
7. **Unresolved findings.** For every review thread, read the latest comment,
   not `is_resolved`: a newer reply can reopen it.

Bot states are precise: `paused`, `stale` (passed on an older head; put that
head in `covers`) or `not-started` (never ran because a prerequisite such as
CI failed; name it in `prerequisite`). Which bots apply comes from the base
branch's configuration, not from habit.

## Prove the change

With the standing review instructions on (the default), prove the change by
reading, as their problem-first step says: the linked issue in full, the PR
description, the PR code against each reported case, and whether current
`main` still has the bug. Do not build reproduction harnesses or rerun tests
CI already ran on the head. Report traced steps as `not-run` with the trace
and `file:line` in their detail.

With standing instructions turned off, show what CI cannot:

- **Bug fix:** a focused test that fails on the base commit and passes on the
  head. Name the test and both results.
- **Feature:** exercise it through the real entry point (the `nemoclaw` CLI,
  onboarding, or the policy or installer path it changes) against the linked
  issue's acceptance criteria.
- **Refactor or docs:** show behavior is unchanged. A docs-only PR must stay
  docs-only.

Report every test or check you ran in `checks`, one state each: `passed`,
`failed`, `defect-reproduced` (the base run that shows the bug; evidence, never
a pass), `env-blocked` (no VPN, service or credentials), `pending`, `skipped` or
`not-applicable`. A failure is `inherited` only when the same test failed on a
named base commit, with the run or output as evidence. If the base lacks the
feature, set `baseResult` to `lacks-feature` and compare with an equivalent
check. Acceptance is never met while a blocking or major finding is open.

## Areas, mapped to NemoClaw's skills

Give every area a verdict with `file:line` evidence, as the review prompt
requires. In NemoClaw:

- **Intent and scope:** the linked issue's acceptance criteria; nothing beyond
  it. Docs-only discipline applies.
- **Design fit:** the patterns `AGENTS.md` and the touched area already use;
  no duplicate helpers or hardcoded stale paths.
- **Correctness:** error paths, sandbox and host boundaries, concurrency in
  long-running agents.
- **Tests:** they assert the changed behavior. Use
  `nemoclaw-maintainer-audit-e2e-assertions` for E2E changes; tests should keep
  the ambient `PATH`.
- **Compatibility:** CLI flags, config files, onboarding, policy files and
  installer pins; upgrade from the last release.
- **Operations:** what a user sees when it fails, logs, and whether
  `nemoclaw-maintainer-e2e` says an E2E lane applies.
- **Security:** run `nemoclaw-maintainer-security-code-review`. Report each of
  the rubric's nine categories as its own area, named `security: <category>`
  (secrets and credentials, input validation, authentication and authorization,
  dependencies, error handling and logging, cryptography, configuration,
  security testing, system security).
- **Performance:** startup, install and sandbox overhead; blast radius across
  agents and platforms.
- **Docs and naming:** the Documentation contract and generated skills, when
  user-facing behavior changes.

## Decide

Use the standing instructions' verdict rules on the exact head (the GitHub PR
review skill's when standing instructions are off). NemoClaw's
`.agents/skills/nemoclaw-maintainer-day/MERGE-GATE.md` and the hard gates in
`PR-REVIEW-PRIORITIES.md`, read from the trusted default branch, are the
repository policy those rules check: report each hard gate and the trusted
checker in `policy.gates` under the names those files use. Whether E2E applies
and how a paused bot is handled come from those files. A failure that
reproduces on the base is classified the way they say, not charged to the
author. Gates the base does not use never count against approval.

Count each problem once. A merge state GitHub blocks only for the missing
approving review passes, because the review supplies it. The required-checks
gate covers only the checks the base ruleset requires; a failing check outside
them belongs to the trusted checker gate alone.

Merge readiness is reported separately in `merge`: an approval can still say
"update the branch first". An approval never merges, and on lines whose
ruleset needs no approving review it is a signal to the author, not a gate.

Recommend updating the branch only with a reason in `merge.update`: the
ruleset requires it, a conflict, a base commit the PR depends on, or an
upstream repair, which names its commit and the failures it fixes.

Give each finding a stable `id` and keep it across rounds. States: `found`,
`introduced` (name the commit), `unresolved`, `fixed` and `reopened` (each with
code or validation evidence), and `superseded` (name the replacement). A fix
settled in an earlier round stays fixed unless you show it came back.

Starfighter publishes Post comment, Request changes and Approve as three separate
GitHub reviews. Before posting it rereads the head and CI, refuses a changed
head, asks the user to confirm any contradiction between the evidence and the
event, and reads the posted review back.

## Write the comment about the change

Use the standing instructions' Google-style review body, re-review body and
inline comment formats and their style rules (the GitHub PR review skill's
when standing instructions are off).

Put each item about a changed line in `inline`, on that line of the head
version, with a GitHub suggestion when the fix is small and certain, and
leave it out of the top-level comment. Starfighter posts them as line comments in
the same review and moves any that are not on a changed line into the comment
as `file:line` text.

A failing check the change did not cause (the same check fails on the base)
is one item in the body: the check's exact GitHub name, that it fails on the
base too, the upstream PRs that fix it, and "update the branch from main and
rerun it; no code change is needed".

When the author is a maintainer or team member, never tell them what "a
maintainer" must do.
