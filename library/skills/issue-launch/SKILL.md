---
name: issue-launch
description: Implement chosen issues and prepare or publish their PRs. Rechecks readiness first, follows an approved research checklist, proves the fix with a test, and applies the project's PR and AI-disclosure rules.
---
# Issue launch

Use after the project adapter and the project's own implementation and PR skills,
which govern method where they exist. Only the issues the user chose; never
substitute others.

## Before coding

Recheck state, ownership, overlapping PRs, the project's open-PR limit and
accepted direction. For a sub-issue, recheck the epic and prerequisites: stop
when a prerequisite is no longer merged as expected or a sibling PR now overlaps.
An issue assigned to the user is their own claimed work. Skip blocked issues and
say why. The user's choice never waives a gate. A stopped issue's reason starts
with what stopped it, in one sentence; checks that passed, such as being open and
unassigned, are left out so they never read as the cause.

When an approved research brief exists, follow its checklist and recheck each
fact it relied on before acting on it.

An issue can take several PRs. Earlier merged or closed PRs are prior work,
never this launch's PR: build only what they left on current main and open a
new PR for it. Continue an existing PR only when it is open and the user's own.
When nothing remains, open no PR: stop with a reason that starts
"Already fixed:" and recommend asking a maintainer to close the issue.

A checklist step that needs an operating system, hardware or service this
environment lacks (reproducing on another platform, a device, a cloud host) is
not a reason to stop. Reproduce the cause with a failing test in code instead,
make the fix, and list the platform check in the PR's validation as not run
here. Stop only when no test in code can show the cause either.

## Implementing

Each issue in its own isolated worktree from the current default branch. Write
the test that proves the fix first, then the change, then run the project's
documented checks. Keep the change inside the issue's scope.

## The PR

Publish only when the run allows it, within repository policy. Follow the PR
template and link the issue. Name each earlier PR as prior work, and use a
closing keyword such as `Fixes #N` only when this PR completes the issue;
otherwise use the template's reference form and say what remains. Report the
PR as `pr` with action `opened` or `continued`; never report an earlier PR.

The project adapter's PR description rules come first, then the repository's
current template. Write the description with the
[explain-product-impact skill](../explain-product-impact/SKILL.md): inside the
template's sections, the user problem, what changes, a concrete before and
after, the validation run and what remains unverified, in plain words for a
reviewer who has not read the issue. Then run the description, the commit
message body and every PR comment or reply through the
[humanizer skill](../humanizer/SKILL.md). Keep issue and PR numbers, commands,
test results and exact claims unchanged.

Apply the project's AI policy: disclosure when it
asks for one, no AI co-author or assisted-by trailers when it forbids them, and
no AI-written descriptions or replies where it requires human text; leave those
for the user. Never merge, never approve your own PR, never change labels or
Project fields, and never post community replies.
