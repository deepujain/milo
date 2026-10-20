---
name: issue-research
description: Research one or more chosen issues before any code is written. Rechecks every triage gate, reads the epic and related work, confirms the behavior still exists, and writes a brief and checklist for the user to approve. Read-only.
---
# Issue research

The first station of a Launch. The user reads the brief and decides whether to
move forward; nothing is written until then. Use after the project adapter and
the project's own planning or reproduction skills, which govern method where they
exist. Read-only: no edits, branches, pushes, comments, labels or assignments.

## For each issue

1. Recheck every gate in the issue-triage skill. Triage was a quick pass; this is
   the careful one, and its verdict replaces triage's.
2. Read the full issue, its comments and linked or related PRs (open, merged and
   closed), the relevant code on the default branch, and the project's
   contribution and scope rules.
3. If it is a sub-issue (check `gh api graphql` for its parent issue and the
   parent's subIssues), read the epic: its description and comments, every
   sibling with state and linked PRs, linked design documents, prerequisites
   (blocked-by, "depends on", earlier slices) and dependent work. An unmerged
   prerequisite is a blocker; name it.
4. Confirm current main still shows the behavior, citing the code path. If merged
   work already covers it, say which PR or commit. Confirming means reading the
   code: when the path that causes it is still on main, the not-already-fixed gate
   passes. A runtime reproduction that needs an operating system, hardware or
   service this environment lacks is not a blocker: say what could not be run.
   The checklist then starts with a failing test that reproduces the cause in
   code (the captured output, inputs or state the report describes), and running
   on that platform becomes a validation step at the end, for the PR to report as
   unverified when it cannot run here. Only evidence that main already fixed the
   behavior blocks.
5. List every earlier PR for the issue in `prior`, open, merged or closed,
   including PRs that only reference it (search PRs for the issue number as
   well as the timeline), with what each fixed. A merged PR that fixed part of
   the issue is prior work: the issue stays open for the rest. When merged work
   covers everything, the issue is blocked with a reason that starts
   "Already fixed:" and recommends asking a maintainer to close it. Never close
   or comment on the issue yourself.
6. Write the brief:
   - explain: under 120 plain words: the problem, who it affects, likely cause
     with file paths, what earlier PRs already fixed and what remains.
   - checklist: 5 to 10 ordered, one-line steps, tests first, covering only
     what remains so nothing an earlier PR shipped is built again.
   - questions: decisions a maintainer must make or record before work starts.
7. Status is ready only when every gate passes and work can start now; otherwise
   blocked or needs-assessment with the exact reason.
   An issue whose report gives no problem, reproduction or expected result is
   blocked: begin the reason with "No details:". Do not write a checklist for
   work nobody has described.
8. A linked document that returns Not Found from a repository you can read has
   moved or gone: search that repository for the file name and cite its new
   path, or note "Stale link: <url>". It is not an access gap.

## Claiming

Say in the brief whether the issue should be claimed before work starts and how
the project expects it (for example `/assign` on Prow repositories, or a short
comment). Never post it. Where the project forbids AI-written community text, the
user writes the claim.
