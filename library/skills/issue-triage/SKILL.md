---
name: issue-triage
description: Find open issues a contributor can take now. Skips claimed work, applies eight readiness gates, ranks by maintainer signals and cites evidence for every verdict. Read-only.
---
# Issue triage

Contributor-side triage: find work to start, not maintainer routing. Use after the
project adapter and the project's own issue skills; their rules win where they are
stricter. Read-only: never change issues, labels, Project fields, assignees or
comments, even when a project's maintainer triage skill would.

## Pool

Start from the live open-issue list kokoro supplies. Issues assigned to other
contributors or closed by another contributor's open PR are skipped without
screening, and issues checked in earlier rounds stay out. Screen in the order
supplied, newest first: unassigned issues are usually taken within days of
filing, so an older one is more likely already covered. When no list is
supplied, list open issues with `gh issue list`, skip assigned ones yourself and
screen newest first.

## Gates

An issue with no description and no comment saying what is wrong, how to
reproduce it or what done looks like is blocked, never needs-assessment: begin
the reason with "No details:". Research cannot recover what the reporter never
wrote. kokoro rules out blank issues before screening; apply the same rule to any
that reach you.

An issue is ready only when every gate passes:

1. Ownership: not assigned to another contributor, and no claim comment ("I will
   take this" or similar) from another contributor in the last 30 days.
2. No competing work: no open PR for it, and no closed PR whose author is still
   iterating. A linked PR still needs this check. A merged PR that fixed only
   part of the issue is prior work, not competing work: name it in the reason
   as "Partial fix #N merged" and judge the issue on what remains.
3. Accepted direction: a maintainer accepted it through a triage-accepted label, a
   milestone, or a comment inviting a PR. needs-triage, needs-decision, wontfix,
   frozen or an equivalent means not accepted.
4. Not a design proposal: an enhancement proposal or RFC-style item goes through
   its design process, not a PR.
5. Not already fixed: no merged change covers it, and the code the issue names
   still has the reported shape on the current default branch. Triage reads code;
   it does not run it. When only a live reproduction could settle it, the issue
   is still ready: begin the reason with "Reproduce first:" and name what to run.
   Research runs it before any code changes.
6. Fits the contributing guide: the project's scope, area ownership and
   contribution rules. The open-PR limit is about the contributor, not the
   issue, and Launch checks it.
7. A test can prove the fix: name it.
8. No external dependency: nothing in another project or another open issue
   has to land first. When it fails, begin the reason with "External
   dependency: <owner/repo or project name>" or "Waits on #<number>".

Report each gate as pass, fail or unsure. Any failed gate rules the issue out.
needs-assessment means no gate failed and Research can settle the unsure ones by
reading code or reproducing. An issue that still needs a design, policy, release
or cross-team agreement fails gate 3 or 4: Research cannot make that decision.

A maintainer of the repository can accept a bug fix or small compatible
improvement that only lacks acceptance: mark it ready and begin the reason with
"Accept before starting:". Features, API or behavior changes and designs still
need the project's own agreement process.

## Ranking

Ranking orders the issues marked ready; it never changes the screening order.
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

A linked file that returns Not Found is not automatically an access gap: GitHub
answers 404 for private repositories too. If the repository itself reads, the
file moved or was deleted. Search that repository for the same file name, then
read and cite it from its new path. If it is gone, write "Stale link: <url>" in
the issue's reason and carry on. Report an access gap only when access would
fix it.
