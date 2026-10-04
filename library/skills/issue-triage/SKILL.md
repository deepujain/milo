---
name: issue-triage
description: Find open issues a contributor can take now. Skips claimed work, applies seven readiness gates, ranks by maintainer signals and cites evidence for every verdict. Read-only.
---
# Issue triage

Contributor-side triage: find work to start, not maintainer routing. Use after the
project adapter and the project's own issue skills; their rules win where they are
stricter. Read-only: never change issues, labels, Project fields, assignees or
comments, even when a project's maintainer triage skill would.

## Pool

Start from the live open-issue list Pulsar supplies. Issues assigned to other
contributors are skipped without screening, and issues checked in earlier rounds
stay out. When no list is supplied, list open issues with `gh issue list` and skip
assigned ones yourself.

## Gates

An issue is ready only when every gate passes:

1. Ownership: not assigned to another contributor, and no claim comment ("I will
   take this" or similar) from another contributor in the last 30 days.
2. No competing work: no open PR for it, and no closed PR whose author is still
   iterating. A linked PR still needs this check.
3. Accepted direction: a maintainer accepted it through a triage-accepted label, a
   milestone, or a comment inviting a PR. needs-triage, needs-decision, wontfix,
   frozen or an equivalent means not accepted.
4. Not a design proposal: an enhancement proposal or RFC-style item goes through
   its design process, not a PR.
5. Still reproduces on the current default branch, and no merged change already
   covers it.
6. Fits the contributing guide and the project's open-PR limit.
7. A test can prove the fix: name it.

A maintainer of the repository can accept a bug fix or small compatible
improvement that only lacks acceptance: mark it ready and begin the reason with
"Accept before starting:". Features, API or behavior changes and designs still
need the project's own agreement process.

## Ranking

After the project's rules: maintainer priority labels and milestones, then
accepted status, then recent maintainer activity, then clear scope. Newcomer
labels such as good first issue only break ties.

## Using project triage skills

A maintainer triage skill (labels, routing, Project fields) explains what the
labels mean and which team owns an area. Read it for that; never apply what it
proposes. An overlap or duplicate skill is a check to run for gate 2.

## Evidence and report

Cite the evidence for every verdict: assignee, PR number, maintainer comment,
label or commit. Begin the summary with how many issues were listed, skipped as
assigned, screened and not reached. A source that cannot be read is an access gap
with the exact missing permission, not an empty result.
