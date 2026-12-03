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

Start from the live open-issue list Starfighter supplies. Issues assigned to other
contributors or closed by another contributor's open PR are skipped without
screening, and issues checked in earlier rounds stay out. Screen in the order
supplied. First come the issues a maintainer opened to contributors, by a label
such as good first issue, help wanted or actionable, or by a milestone. Then
come the rest, and last the ones a label holds for a decision, more information
or design. Each group runs newest first, because unassigned issues are usually
taken within days of filing. Newest issues alone are mostly not triaged yet, so
screening them first finds almost nothing accepted. When no list is supplied,
list open issues with `gh issue list`, skip assigned ones yourself and screen in
the same order.

## Gates

An issue with no description and no comment saying what is wrong, how to
reproduce it or what done looks like is blocked, never needs-assessment: begin
the reason with "No details:". Research cannot recover what the reporter never
wrote. Starfighter rules out blank issues before screening; apply the same rule to any
that reach you.

An issue is ready only when every gate passes:

1. Ownership: not assigned to another contributor, and no claim comment ("I will
   take this" or similar) from another contributor in the last 30 days.
2. No competing work: no open PR for it, and no closed PR whose author is still
   iterating. A linked PR still needs this check. A merged PR that fixed only
   part of the issue is prior work, not competing work: name it in the reason
   as "Partial fix #N merged" and judge the issue on what remains.
3. Accepted direction: a maintainer accepted it through a triage-accepted label, a
   milestone, or a comment inviting a PR. needs-decision, wontfix, frozen, a
   maintainer declining it or asking for more information, or an equivalent
   means not accepted. A concrete defect needs no acceptance: a bug whose wrong
   behavior the current code shows, docs that contradict the code, or a missing
   or broken test. It passes this gate unless the live repository policy
   requires acceptance or assignment before a PR (quote it). needs-triage alone
   does not fail it: begin the reason with "Not yet triaged:".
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

A maintainer of the repository can accept a small compatible improvement that
only lacks acceptance: mark it ready and begin the reason with
"Accept before starting:". Features, API or behavior changes and designs still
need the project's own agreement process.

## Ranking

Ranking orders the issues marked ready; it never changes the screening order.
After the project's rules: maintainer priority labels and milestones, then
accepted status, then recent maintainer activity, then clear scope. Newcomer
labels such as good first issue only break ties.

When the project names no priority lanes, give each ready or needs-assessment
issue one of these lanes, and rank ready issues in this lane order after
maintainer priority:

1. `Low-hanging fruit`: a small, clear fix in one or two files with an obvious
   test.
2. `Defect`: a low or medium severity bug with a clear cause in the code.
3. `Docs`: docs or examples that are wrong, missing or out of date.
4. `Tests`: a missing, broken or flaky test.

Anything else, such as a feature or refactor, gets no lane.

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
