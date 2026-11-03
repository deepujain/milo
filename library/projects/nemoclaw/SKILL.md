---
name: nemoclaw-pr-contribution
description: >-
  Contribute PRs to NVIDIA/NemoClaw (OpenClaw plugin for OpenShell). Pick an
  issue, implement, prepare branch/commit/PR with sign-off, or sweep existing
  NemoClaw PRs/MRs through CI/review feedback. Use when the user wants to
  contribute to NemoClaw, pick a NemoClaw issue, do a NemoClaw PR, sweep open
  NemoClaw PRs/MRs, says "follow the NemoClaw PR recipe", "next issue for
  NemoClaw", "deep batch", or uses the one-word trigger "sweep" when the
  active repo/thread context identifies NemoClaw.
---

# NemoClaw PR Contribution Recipe

## Branch routing

This adapter covers the `main` contribution line. For an explicit `v1` branch,
v1 PR, or `nemoclaw-v1` request, read [the v1 adapter](../nemoclaw-v1/SKILL.md)
and execute that adapter instead of this recipe's main-specific commands.
Refresh a PR's actual base before routing. Both lines share the repository's
authored-open limit; selecting v1 does not create extra slots. An unspecified
NemoClaw request retains this adapter's scope unless the active user context
explicitly selects v1. Do not run both adapters for the same PR.

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

For the complete issue-or-Slack-thread workflow through human-review handoff,
including separate draft-exit and human-review gates, exact-head evidence, and the
final readiness matrix, read [`references/issue-to-human-review.md`](references/issue-to-human-review.md).

Also apply the shared OSS contribution quality protocol in [../../references/contribution-quality.md](../../references/contribution-quality.md);
project-specific instructions below override it when they conflict.

Before acting, read [references/upstream-skills.md](references/upstream-skills.md)
and the current public instructions in the NemoClaw checkout. Kokoro owns sweep
orchestration and queue policy; NemoClaw's public skills own the repository
stage being executed. Current NemoClaw policy takes precedence over duplicated
commands or examples in this recipe.

For every sweep and replenishment slot, create or refresh the shared durable
decision and verification receipt. A queue slot counts only once its
independently validated PR is open.

When the user asks to contribute a PR to NemoClaw, pick the next issue, or "follow the recipe", do the following in order. **Before making any code changes:** set upstream if needed, switch to main, pull from upstream, create the new branch; **then** implement the fix.

**Repo:** [NVIDIA/NemoClaw](https://github.com/NVIDIA/NemoClaw) - open source stack for running OpenClaw always-on assistants safely with OpenShell. Apache-2.0. Contributions require **signed-off commits** (`git commit -s`) and **verified (SSH-signed) commits** (`-S`).

**Git commands:** The agent **must** run all git commands directly via the integrated terminal. **CRITICAL:** Before executing or suggesting any sync, checkout, or commit, the agent must run `git status` and `git branch` silently to verify the current state. If the local state already matches the target (e.g., already on the correct branch, already up to date with upstream/main), **skip the command and proceed immediately to the next step.** Never use platform-specific sync widgets if terminal access is available. Use explicit `-m` messages and the current upstream hook/validation contract; do not bypass hooks by default. Apply permission behavior through the selected runtime adapter.

**Lessons:** detailed lessons from real contributions live in [references/lessons.md](references/lessons.md);
read the matching section when a step below names it.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Kokoro common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Kokoro deltas.
Reading maintainer skills grants no authority (see the maintainer boundary in
[upstream skill routing](references/upstream-skills.md#maintainer-boundary)).
A platform banner that says “maintainer approval” does not prohibit routine CI
execution approval when the current task authorizes it and the authenticated
account has the required access. Apply the shared [workflow-gate procedure](../../references/pr-lifecycle.md#resolve-workflow-gates-before-escalating).
No project skill authorizes a write the current Kokoro command does not allow.

- **Triage:** `.agents/skills/nemoclaw-maintainer-cross-issue-sweep` (overlap check), `.agents/skills/nemoclaw-maintainer-triage`, `.agents/skills/nemoclaw-maintainer-verify-stale` (maintainer, meaning only)
- **Research and plan:** `.agents/skills/nemoclaw-contributor-onboard`, `.agents/skills/nemoclaw-contributor-plan-issue`
- **Implement and test:** `.agents/skills/nemoclaw-contributor-implement-issue`, `.agents/skills/nemoclaw-contributor-update-docs`, `.agents/skills/nemoclaw-contributor-update-dependencies`
- **PR and publish:** `.agents/skills/nemoclaw-contributor-create-pr`
- **CI and repair:** `.agents/skills/nemoclaw-maintainer-classify-ci-failure`, `.agents/skills/nemoclaw-maintainer-e2e` (run or inspect E2E within authorized access), `.agents/skills/nemoclaw-maintainer-fix-e2e-failures`, `.agents/skills/nemoclaw-maintainer-audit-e2e-assertions` (before a repair push or costly rerun)
- **Review:** `.agents/skills/nemoclaw-maintainer-security-code-review`, `.agents/skills/nemoclaw-maintainer-find-review-pr` (maintainer, meaning only). When Kokoro reviews someone else's PR for the user, a NemoClaw maintainer, these are the review policy: follow [references/peer-review.md](references/peer-review.md).
- **Product:** `.agents/skills/nemoclaw-user-guide`, `.agents/skills/nemoclaw-skills-guide`

## Shared execution guardrails

Apply the shared [execution guardrails](../../references/execution-guardrails.md)
and the test-scope and CI-scope rules in the shared
[source-of-truth rules](../../references/contribution-quality.md#source-of-truth-rules).
Project deltas:

- **Docs-only discipline.** If the issue or reviewer frames the work as documentation, onboarding copy, or docs UX, keep the PR docs-only unless a maintainer explicitly asks for runtime behavior. Do not add source, manifest, config, onboarding prompt, or test changes to "prove" a docs clarification. If code behavior looks wrong, call it out as a separate follow-up instead of expanding the PR.
- **Goal-gated PR communication.** Keep routine analysis, repair, retry, rerun, and recovery progress off the PR. Do not post a top-level PR status comment while the defined repair or readiness goal is still in progress. Work silently until one unchanged latest PR commit satisfies the requested goal, including current CI, terminal CodeRabbit, exact-head PR Review Advisor, required checks, signatures/conflicts, and applicable E2E evidence. Then post at most one concise comment, and only when it conveys a material result or change that helps a reviewer act. Do not post per-commit validation summaries, repeated check matrices, transient infrastructure diagnoses, "still working" notes, rerun notices, or RFR/RFM announcements. Before completion, communicate only when a specific reviewer thread requires an answer, a human decision or permission is required, a durable external blocker needs human action, or the user explicitly asks for a post. A bare automation command such as `@coderabbitai review` is allowed only when the stable latest commit needs it to obtain a required terminal review; do not pair it with narrative progress commentary.
- **One durable top-level receipt.** Before posting, find the author's existing
  top-level status/evidence comment and update it instead of adding a new one,
  following the receipt rules in [the lifecycle reference](references/issue-to-human-review.md#5-report-and-finish-at-the-requested-boundary).

**Workflow order (do in this sequence):**
0. **Recent merged PR scan** - Before picking a new issue, scan the latest 10 merged NemoClaw PRs from other contributors and extract current repo practices (§2.0).
1. **Sync / rebase** - Keep local code latest: fetch upstream, checkout main, pull. Do this before creating your branch or making any code changes.
2. **Create branch** - From the updated main, create the feature branch (e.g. `fix/NNNNN-short-description`). No code changes before the branch exists.
3. **Implement** - Make only the changes needed for the issue (§4).
4. **Build, test, update tests** - Build if the project has a build step, add or update tests for changed behavior, and run the suite (§4, §4.1). Fix any failures before committing.
5. **Commit and push** - Run `git commit` and `git push` directly with the correct flags (§5, §6).

## 1. Set upstream (one-time per clone)

If the user cloned from their fork, add NVIDIA as upstream:

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
git remote add upstream https://github.com/NVIDIA/NemoClaw.git
# or: git remote add upstream git@github.com:NVIDIA/NemoClaw.git
git fetch upstream
```

## 1.1 Set up SSH commit signing (one-time per machine)

NVIDIA/NemoClaw requires verified commit signatures (branch protection rule). Use SSH signing with the existing GitHub SSH key, registered on GitHub as a **Signing Key** (not just Authentication). When signing is not yet configured on this machine, follow [setup](references/setup.md#ssh-commit-signing).

## 2. Pick an issue

- **QA blockers are the highest priority.** QA marks them on GitHub with
  labels: `QA Test Blocker` (blocks nightly QA testing), then
  `Recommended Blocker` (proposed release blocker), then `NV QA` (filed by the
  NVIDIA QA team). Kokoro lists these issues and puts them first in the
  candidate order; screen them in that order and name each ready issue's lane
  (`Test blocker`, `Release blocker`, `QA bug`). The labels are the only QA
  source: do not read Slack or the bug tracker for it. A missing label is QA's
  to fix, so never infer a QA lane without one.
- **Apply the public priority lanes in order.** Explicit user or maintainer
  assignments come first. Then follow NemoClaw's current published daily flow:
  QA test blockers and release blockers (above), QA bugs, accepted current-sprint
  or current-release work, ready PR reviews, and existing work in progress. Existing assigned work that
  already has a PR belongs in maintenance or review; it is not a new
  replenishment candidate.
- **Use GitHub Project fields for ranking.** Treat the Project `Priority` field
  as the priority source of truth and the Project `Status` field as the workflow
  source of truth, within each lane above.
- **Read the maintainer triage policy for context.** In the current checkout or
  on GitHub, read `.agents/skills/nemoclaw-maintainer-policies/references/`
  `daily-flow.md`, `workflow-policy.md`, `triage-instructions.md` and
  `label-taxonomy.json` to interpret lanes, labels, Priority and Status the way
  maintainers apply them. This is read-only context: never set Issue Type,
  labels, Project fields or triage comments, and never run
  `nemoclaw-maintainer-triage` as a contributor.
- **First run the recent merged contributor scan (§2.0).** Do not start a new issue from stale mental models; NemoClaw changes quickly, especially around onboarding, installer, policy, E2E, and migrated TypeScript paths.
- Prefer well-scoped issues from [NVIDIA/NemoClaw issues](https://github.com/NVIDIA/NemoClaw/issues).
- **Rank within a lane by public priority and release proximity.** After an issue
  passes every ownership, scope, overlap, linked-development, evidence, and
  environment gate, prefer stronger Project priority and then work accepted for
  the current or next planned release. Verify live Project or milestone state
  rather than inferring intent from age, labels, or issue wording. Ranking never
  overrides a hard gate or justifies speculative scope.
- **Prefer `gh` for issue and PR discovery.** Run `gh auth status` first. If auth is healthy, use:
  - `gh issue list --repo NVIDIA/NemoClaw --state open --limit 100`
  - `gh issue view <number> --repo NVIDIA/NemoClaw`
  - `gh pr list --repo NVIDIA/NemoClaw --author {{you.github}} --state open`
- **Fallback when `gh` is unavailable or unauthenticated:** use web fetch on the GitHub issues and PR list pages, then fetch individual issue pages for details.
- **Read the full issue before choosing it.** Check the issue body, comments, linked PRs, referenced commits, and any maintainer guidance.
- **Treat scope labels as hard gates.** Do not branch, edit, or open a PR for an issue labeled `needs: triage`, `needs: design`, or `needs: unblock` until a maintainer removes the gate or explicitly approves the proposed scope and direction. A clear reproduction or seemingly obvious patch does not override the label.
- **Do not pick an issue that already has an active PR** unless the user explicitly asks you to work on that existing PR. If the issue timeline or linked development shows an open PR for the same fix direction, skip the issue.
- **Reject externally gated candidates before assignment.** Enumerate every
  prerequisite needed for the candidate's own focused and repository
  validation to pass. If clean implementation, validation, publication, or
  review readiness depends on one or more unmerged fixes already owned by
  another contributor, do not assign or start the issue. Record the dependency
  PRs and owners, then choose an independent candidate. Do not duplicate their
  changes, weaken the new candidate's validation, or treat a locally complete
  but dependency-failing branch as a usable replenishment slot.
- **Search beyond the issue number.** Before starting, search PRs by issue number, issue title keywords, error text, and touched subsystem/file names. A PR may already exist without mentioning the issue number directly.
- **Repeat the collision search immediately before the first push or PR creation.** Long builds, full test matrices, and review preparation can give another contributor time to publish the same fix after the initial screen. Fetch upstream, search open PRs again by issue number, title/error text, and affected files, and stop without pushing when new work now owns the issue. Prefer the existing PR when it has equal or stronger coverage.
- **Audit merged and closed replacement work, not only open PRs.** An issue can remain open after the exact fix merged when the earlier PR used `Refs #NNNN` instead of `Fixes #NNNN`. Search merged and closed PRs, referenced commits, and current `main`; compare the reported behavior and acceptance criteria against the shipped implementation before treating the open issue as available. If current `main` already contains the fix, skip the issue and record the stale linkage instead of opening a duplicate PR.
- **A PR-limit closure does not release claimed work.** If a contributor's exact implementation was closed automatically only because they exceeded the repository's open-PR limit, treat the issue as still claimed while their source branch, signed commit, and demonstrated intent remain available. Do not recreate their completed patch under another account merely because the bot closed the PR; wait for the author to reopen after reducing their queue or for a maintainer to explicitly invite replacement work.
- **Treat maintainer design feedback as binding.** If issue or PR discussion says an approach is wrong for NemoClaw, do not re-open that approach in a fresh PR.
- **Check existing open PRs** to avoid collisions. Avoid issues that touch the same files or areas as the user's existing open PRs.
- **Check all open PRs that touch the same hot files, not just the issue number or the user's PR list.** For NemoClaw, files like `bin/nemoclaw.js`, `bin/lib/onboard.js`, workflow files, and core tests often have multiple concurrent PRs. Before picking an issue or declaring a PR "clear", search open PRs by file path / subsystem and note overlapping work.
- Fetch issue details if needed to confirm scope.

### 2.1 Deep batch mode

When the user says **"deep batch"**, "pick 10 good solid issues", or asks for a batch of substantial NemoClaw PRs, follow [deep batch mode](references/setup.md#deep-batch-mode).

## 2.0 Recent merged contributor scan

Before picking or implementing a new issue, scan the latest merged PRs from other contributors so the fix follows the current repo shape, tools, and validation standard. This is a quick calibration step, not an excuse to copy unrelated code.

```bash
gh pr list --repo NVIDIA/NemoClaw --state merged --limit 30 \
  --json number,title,author,mergedAt,headRefName,url \
  --jq '[.[] | select(.author.login != "{{you.github}}")][0:10]'
gh pr view <number> --repo NVIDIA/NemoClaw \
  --json number,title,author,mergedAt,body,files,reviews,comments
# same subsystem as the candidate: also inspect the diff
gh pr diff <number> --repo NVIDIA/NemoClaw --patch
```

Extract file locations, validation commands, design patterns, reviewer
expectations, testing strategy, PR body shape and Advisor handling using the
[merged-PR scan checklist](references/lessons.md#merged-pr-scan-checklist).
The scan output should influence the work plan and PR body. Mention only the
relevant borrowed pattern or validation in the PR, not the whole scan.

Before claiming a candidate, also read [lessons](references/lessons.md#issue-selection-and-scope)
(section: Issue selection and scope).

## 3. Sync and create branch (before any code changes)

**Do this before making any fixes.** Switch to main, update from upstream, then create the feature branch.

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
git fetch upstream
git checkout main
git pull upstream main
git checkout -b fix/NNNNN-short-description
```

If there are uncommitted changes: `git stash push -m "description"` then run the commands above, then `git stash pop` after creating the new branch.

## 4. Implement (only after the new branch exists)

- Make only the changes needed for the issue.
- NemoClaw uses TypeScript/JavaScript, Python (blueprint), and Shell. Follow existing style and the project's `.editorconfig` if present.
- **Tests:** Run the project test suite (§4.1) after making changes. When your change affects behavior that is already covered by tests (e.g. a mapping or CLI output), **update the test expectations** so they match the new behavior. Add or extend tests when the change introduces or modifies logic that should be covered (e.g. new helper, changed config). Do not leave tests failing or outdated; fix or add tests as part of the same PR.
- **Keep `src/lib/onboard.ts` thin.** New logic belongs in focused helpers under `src/lib/onboard/**`. Do not edit migrated legacy paths.
- Optionally run the installer or smoke steps in a supported environment (e.g. `./install.sh`); project is alpha and may have rough edges.
- **Do not rely on code reading or AI intuition alone.** If the issue is runtime-, environment-, install-, networking-, container-, onboarding-, or integration-sensitive, gather real execution evidence in a matching local or scripted environment before opening or updating a PR.
- **Validate the documented user journey.** For changes that affect installation, onboarding, connection, inference, lifecycle, or recovery, exercise the relevant documented user journey in addition to focused tests. If the required environment is unavailable, state the exact untested boundary in the PR instead of claiming complete validation.

Before implementing or testing a fix, read [lessons](references/lessons.md) (sections: Testing,
Lifecycle state and cleanup, Security, CI, workflows, and release inputs) for the touched area.

## 4.1 Build and test locally (before push or PR)

**Run these from the repo root before committing or opening a PR** so the change compiles and tests pass.

**Build** (if you touched TypeScript in `nemoclaw/`):

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
cd nemoclaw && npm install --ignore-scripts && npm run build && cd ..
```

**Test** (always run before push/PR):

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
npm test
```

This runs `node --test test/*.test.js`. Fix any build or test failures before committing (§5).

Do not run `npm run build:cli` and tests that import `dist/**` in parallel; the
build must finish first or the test can fail on a missing compiled module.

If the full suite reproduces **pre-existing unrelated failures** in the current environment, do not pretend the suite is green. Record the exact failing files/tests, run the narrowest relevant local validation for the changed area (for example `npx vitest run test/cli.test.js`), and call out both the scoped passing check and the unrelated failures in the PR body.

For environment-sensitive fixes, the narrowest relevant validation is often **not enough by itself**. Add at least one realistic check that exercises the reported workflow ([examples](references/validation-by-area.md#environment-sensitive-checks)). If you cannot produce real-environment evidence, say so plainly and do not present the PR as validated.

Choose extra validation for the touched area from
[validation by area](references/validation-by-area.md). For typecheck,
formatter, lockfile, worktree, or hook surprises, read
[lessons](references/lessons.md#tooling-and-local-validation) (section: Tooling
and local validation).

## 5. Commit (sign-off required)  - the agent runs commit directly

- **Sign-off:** NemoClaw requires [DCO](https://github.com/NVIDIA/NemoClaw/blob/main/CONTRIBUTING.md) sign-off. Every commit must use `-s` or `--signoff`.
- **Author and Signed-off-by:** GitHub username is **{{you.github}}**. Use real name and email so both **Author** and **Signed-off-by** show **{{you.name}} &lt;{{you.email}}&gt;** (not your computer username or the GitHub username). Always use `-c user.name="{{you.name}}" -c user.email="{{you.email}}"` and `--author="{{you.name}} <{{you.email}}>"`. Put `-c` on `git`, not on `commit`.
- **Treat repository Git identity as test-contaminated state.** Tests and fixtures can write `Test User <test@example.com>` into the shared worktree config. After the final test run and immediately before every commit or amend, inspect `git config --show-origin --get user.name` and `user.email`, restore them if needed, and still pass the explicit `-c user.*` plus `--author` arguments below. Never rely on a previously correct config.
- **Message:** Clear summary; reference the issue (e.g. `Fixes #NNNNN`). Use **single quotes** in shell to avoid zsh history expansion.
- **Preserve the upstream hook contract.** Run required hooks and validation. If a hook is unavailable, follow the documented substitute and report its limitation; do not skip it merely to simplify publication.
- **Commit only the fix files.** Do not add or commit any `PR_NNNNN_body.md` (that file is for copy-paste only).
- **Verify after commit:** Run `git log -1 --format='%B'` and remove any tool-attribution trailer before delivery.
- **Stop on GitHub `no_user`.** Immediately after each push, query every PR commit through GitHub's commit API. Local `%G? = G` is insufficient: if GitHub reports `verification.verified: false` or `reason: no_user`, do not post a completion/review comment or wait for CI. Keep the readiness gate blocked and use current upstream recovery. Do not rewrite already published commits; repair unpublished identity/signing state before the next permitted publication.

**Commit command (agent runs this directly):**

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
git add <list of changed files>
git -c user.name="{{you.name}}" -c user.email="{{you.email}}" commit -s -S --author="{{you.name}} <{{you.email}}>" -m 'fix(scope): short summary

Fixes #NNNNN'
```

**Amend command for an unpublished commit only:**

For a published PR, add a follow-up commit or use an explicit upstream recovery
decision; do not amend away the reviewed remote head.

```bash
cd {{you.checkouts}}/worktrees/nvidia/nemoclaw
git -c user.name="{{you.name}}" -c user.email="{{you.email}}" commit --amend -S -s --author="{{you.name}} <{{you.email}}>" -m 'fix(scope): short summary

Fixes #NNNNN'
```

For wrong-branch recovery and rebase pitfalls, read
[lessons](references/lessons.md#git-and-branches) (section: Git and branches).

## 6. Push and open PR  - the agent runs push directly

Use the current upstream contributor-create-pr publication reference rather
than an unguarded push recipe. Supply repository, branch, local publication SHA,
expected remote state and PR identity. Prove the reviewed remote SHA remains an
ancestor, perform the exact conditional ref update, and verify remote/PR readback
and GitHub commit verification. A lease alone does not authorize history rewriting.
Stop on changed or unknown state under the upstream recovery contract.

Let a normal `git push` own final publication validation: the pre-push gate
builds the required artifacts and runs the publication checks, so do not run a
redundant explicit `validate:pr` immediately before it (details in
[lessons](references/lessons.md#tooling-and-local-validation)).

Prepare the trusted PR template, including PR-body DCO, before the separate PR
creation write. Before writing any branch, apply the current upstream
source-repository eligibility gate. If required CI or manual PR E2E is
same-repository-only, use an authorized `NVIDIA/NemoClaw` branch or stop before
publication for an identified repository-branch owner; never open a predictably
ineligible fork PR as a draft. Use a fork only when every required path supports
fork heads and the task authorizes that fork. Code-changing and sensitive PRs
start draft; non-sensitive docs may use the upstream exception. For an eligible
code PR the creation command includes `--draft` and the selected source branch:

```bash
gh pr create --repo NVIDIA/NemoClaw --base main --head <eligible-owner>:<branch> --draft --title 'fix: short summary (Fixes #NNNNN)' --body-file PR_NNNNN_body.md
```

Use the actual approved base/branch/title/body. Reconcile the created PR's
identity, head, metadata and draft mode under the upstream one-creation/recovery
budget. Publication is not an atomic push-plus-PR transaction.

Follow [the two readiness gates](references/issue-to-human-review.md) after
creation and every update. Use an existing authorized continuation when
available; otherwise report the exact pending gate without inventing a
successful result or silently scheduling a new recurring task.

## 7. PR description and handoff

- Create a local file (e.g. `PR_NNNNN_body.md`) for the PR description; do not commit it. Use it for copy-paste into the GitHub PR description.
- **PR title:** Include the issue number so the PR links to the issue and is easy to find. Use: `fix: short summary (Fixes #66)` or `fix: short summary (#66)`. Example: `fix: use nvcr.io/nim/nvidia/nemotron-3-nano for NIM local pull (Fixes #66)`.
- **PR body format:** Read `.github/pull_request_template.md` on the PR's base branch and fill its current sections, ending with `Signed-off-by: {{you.name}} <{{you.email}}>`. Do not carry section names over from an older template or from v1. Include "Fixes #66" (or Closes #66) only when the PR fully resolves the issue so GitHub auto-closes it on merge; otherwise use `Refs #66` and explain the remaining scope.
- **PR description rules (NemoClaw Classic, base `main`).** Think like an architect, implement like a principal engineer in Classic's actual stack, and explain like a technical writer.
  - **Write like a human:** concise, natural and specific to the change. Do not repeat a generic template or fill sections with stock phrases.
  - **Lead with the problem and outcome:** what failed, what triggered it, and what users experience after the fix.
  - **Explain the key decision:** why the fix belongs in that component, and any tradeoff that matters.
  - **Report actual validation:** the checks run and their results, and anything deferred or unverified. Never imply a test ran when it did not.
  - **Keep necessary context:** issue links, dependencies, compatibility changes and material risks.
  - **Describe the final implementation:** leave out abandoned approaches and conversation history.
  - **Scale the detail:** a small fix usually needs a few sentences plus validation. Use headings when they help.
  - **Vary the structure:** do not use the same headings, opening sentence or layout for every PR. Choose the form that best explains the change: a short narrative, a before/after example, a few focused bullets, or sections for a complex change. Keep the problem, outcome, key decision and validation clear without turning them into mandatory headings. Follow any required repository template. Aim for natural variation that helps the reviewer, not novelty for its own sake.
  - **Follow Classic's current conventions:** its required title format, PR template and labels, targeting `main`. Verify each requirement on the live repository rather than importing v1 rules.
  - **Keep public prose clean:** no local paths, internal orchestration or tool names, secrets, em dashes, or claims about unpushed work.
  - **Keep readiness separate:** claim the PR is ready only after Classic's applicable review, CI and E2E gates pass on the latest commit.
- **Documentation Writer Review is revision-bound evidence.** After every commit, merge-from-main update, conflict resolution, or maintainer push, rerun or refresh the documentation review and update its head/blob receipt metadata to the latest PR commit. Do this even when the final change is test-only: the receipt attests to the complete final change set, not only the latest file. In the PR body and review comments, say `latest PR commit <sha>` or cite the SHA directly; do not use `current-head` or `exact-head` as revision terminology.
- **Evidence it works is mandatory.** Every PR must show concrete validation, not just "looks correct". For normal code changes, include the exact local test/build commands and outcomes. For environment-sensitive fixes, include the real workflow or smoke/e2e evidence that matches the bug report.
- **Launch every Quality Gate honestly.** Mark whether tests were added, existing tests cover the change, or tests are not applicable with a concrete justification. For sensitive paths, either cite the reviewer/approval link or explicitly say review is pending. For skipped, non-success, or missing CI, name the check and justification or leave it pending rather than implying it passed.
- **DGX Station evidence is a real section.** For Station/platform changes, include tested commit, profile/scenario, result, and supporting evidence links. For non-Station changes, explicitly mark the fields not applicable instead of deleting the section.
- **Use `npm run check:diff` when hooks are skipped or unavailable.** Recent merged PRs cite this as the broad gate substitute for normal `pre-commit`, `commit-msg`, and `pre-push` hooks. Pair it with targeted tests for the changed behavior.
- **Before/after evidence is preferred.** For runtime bugs, health probes, installer failures, and workflow behavior changes, include a short pre-fix failure and post-fix success signal when feasible. If live repro is unavailable, say what environment was missing and which focused tests exercise the failing contract.
- **Writing pass:** Before handing off `PR_NNNNN_body.md` or any PR comment/review reply, run the final prose through the Kokoro `humanizer` skill at `library/skills/humanizer/SKILL.md`. Keep issue numbers, commands, evidence, and exact claims unchanged.
- **Do not open PRs based on AI alone.** If you only have code inspection and no meaningful validation, stop and gather evidence before opening the PR.
- After implementing and testing, the agent runs commit and push directly, then creates the PR with `gh` when auth is available. If PR creation fails because of auth or repo permissions, say that explicitly and provide the deep link plus the local PR body path.

Before writing the PR body or docs, read [lessons](references/lessons.md#pr-body-and-documentation)
(section: PR body and documentation).

## 8. Fixing an open PR (conflicts, review feedback, or updates)

When the user shares a PR URL, it means there is something to act on: reviewer comments, CI/CD failures, merge conflicts, or a requested rebase. **Always read the PR page first.** Inspect CodeRabbit applicability and findings, human feedback and CI. Check actual mergeability; a behind count is not a conflict. Resolve conflicts through the upstream-permitted base integration and publication procedure.

If the user shares a PR URL, **use that PR**. Do not open a second PR for the same issue. Check out the PR branch, make the fix there, commit, and push back to that existing PR unless the user explicitly asks for a replacement branch.

If the user shares a NemoClaw author PR-list URL or says "open NemoClaw PRs/MRs", treat that as a request to sweep every currently open PR for that author in `NVIDIA/NemoClaw`: list PRs, inspect CodeRabbit, bot, human review comments, CI checks, out-of-date/conflict state, and stale/cancelled statuses for each PR; fix actionable issues on existing branches; push follow-up commits directly; then re-check and report the NemoClaw readiness matrix with one column per PR to the user. Do not post routine sweep progress or per-PR status comments on GitHub. The matrix is the private handoff after action, not a substitute for action. If a pushed fix leaves checks pending, especially CodeRabbit `PENDING` after a new head commit, do not call the PR clear. Poll when practical, schedule a delayed CI/review follow-up when the user requested it and tooling supports it, or mark the PR as `rerunning: CodeRabbit pending` in the user handoff with the exact check still open.

Treat an authored draft as active maintenance. Use the separate draft-exit and
human-review-readiness gates in [the lifecycle reference](references/issue-to-human-review.md):
promote only when Gate A passes, then collect newly triggered automation before
Gate B. A post-promotion pending review is not by itself a reason to toggle
back to draft; keep/return to draft for candidate-owned repairs as upstream
policy requires. Name a blocked gate and its owner without inventing a rerun or reviewer request.

CodeRabbit: challenge first. A new CodeRabbit finding is answered on its thread
before any code changes for it: reply once with the exact code path, the tests
that cover it and runtime evidence, and ask it to separate a demonstrated defect
from an optional improvement. Code changes for it only when CodeRabbit's answer
shows a defect. A round never exists only to satisfy CodeRabbit; CI, images, the
PR Review Advisor and E2E are repaired in code as usual. A minor or quick-win
finding on a head where every gate is green never starts a round; see
[check-cycle §15](../../references/check-cycle.md#15-weigh-a-review-bot-finding-against-the-round-it-costs).

Draft exit: eligible for opt-in automation after a clean repair. When the run's
"Mark clean drafts ready for review" switch is on, Kokoro leaves draft once Gate A
passes on the unchanged head: `CI / Pull Request`, managed images, governance and
security checks, Portable Profile E2E and the PR Review Advisor (`Require no
Advisor blockers` successful) are all green. What runs on a draft: those, with the
Advisor starting after `CI / Pull Request` completes. What waits for ready for
review: CodeRabbit (`.coderabbit.yaml` sets `drafts: false`), self-hosted E2E
qualification (`.github/copy-pr-bot.yaml` sets `auto_sync_draft: false`) and the
governance workflows that list `ready_for_review`. Promotion also lets GitHub
request the code owners. Collect those results for Gate B before calling the PR
ready for human review. Dispatched E2E comes last: once Gate B is green on a
ready PR whose source branch is in `NVIDIA/NemoClaw`, a Goal dispatches the
selected suites for that exact head with the repository's
`nemoclaw-maintainer-e2e` manual PR procedure, waits for the run and repairs a
PR-caused failure. Staging Launchable jobs stay out unless separately authorized.

Local review: `tools/pr-review-advisor/specialists/*.md` on the base. These are
the PR Review Advisor's specialist rules. In a Goal, the agent commits each
repair without pushing it. Before the push, Kokoro has a separate read-only
agent review the commit against these rules and returns any blocking finding
to the same conversation, so one push carries what the Advisor would otherwise
find one round at a time. Where `npm run review:local` can run (a Linux host
with OpenShell and `PR_REVIEW_ADVISOR_API_KEY`), the agent runs it too.

Local tests: `npx vitest run --project cli --project integration --project e2e-support --coverage=false {files}`.
This is the CLI shards' own command. When CI tests failed on the pushed head,
Kokoro reruns those test files on the repair commit merged with the base, as CI
tests it, before pushing.

At the start of every repeated sweep, reconcile the previous/recent authored PR
set with the current open set; a departed PR must never disappear from the
report silently. Follow [departed-PR reconciliation](references/repair.md#departed-pr-reconciliation).

### PR repair and replenishment

Plain `sweep` and `Kokoro sweep` are compatibility aliases for repair-only
`Kokoro repair`; they maintain existing PRs and do not select a new issue.
`Kokoro launch`, `sweep and replenish`, and their documented aliases first
repair every existing PR and then restore eligible queue slots. A scheduled
task whose saved objective explicitly includes replenishment keeps that
behavior even if its display name still contains `sweep`. Follow the shared
[contribution queue procedure](../../references/contribution-queues.md) and
[queue policy](references/queue-policy.md). Project deltas:

- **An explicit user pause overrides replenishment.** When the user says no new
  PRs, pause issue selection, branch creation, pushes for unpublished work, and
  PR creation until the user explicitly resumes them. Continue reconciling
  departed PRs and maintaining every existing open PR through conflicts, CI,
  reviews, and base updates. Do not interpret a later `sweep` or scheduled
  heartbeat by itself as permission to resume new-PR creation.
- During Replenish, after open-PR maintenance and departed-PR reconciliation,
  always run the replenishment gateway unless an explicit user pause is
  active. An empty authored-PR queue is not a no-op condition: run issue
  discovery, overlap and linked-development checks, and the recent-merged-PR
  calibration instead of returning only `No open PRs`.
- NemoClaw enforces a maximum of **10 open PRs per non-exempt contributor** via
  `.github/workflows/pr-limit.yaml`; the newly opened PR counts toward that
  total, so do not attempt an eleventh PR. Read the current workflow before
  relying on an exemption because the core-maintainer list can change. Treat
  ten as the queue target and hard ceiling; every replenishment reads
  `.github/pr-limits.json` from current canonical `main` and uses the lower of
  the live `{{you.github}}` entry and the configured target.
- Treat queue health as a stricter gate below the numeric limit: do **not** open
  a new PR while authored branches are stale, conflicting, red, blocked on
  runner approval you have not surfaced, or waiting on follow-up you can still
  handle in the same sweep. An authored draft with contributor-actionable work
  is unhealthy until that work is complete; finish its readiness path before
  publishing another PR. For surfaced runner, advisory-lane, and
  maintainer-only gates, and for finishing below target, apply
  [queue-health gate classification](references/repair.md#queue-health-gate-classification).
- Run each new-PR recipe independently end to end. Never lower evidence or
  scope standards merely to reach the target count.
- Report the outcome explicitly in the sweep output: `opened new PR`,
  `issue selected, PR in progress`, or `replenishment skipped` with the exact
  blocker such as queue still unhealthy, overlap risk, no good candidate, or
  maintainer policy friction.
- **Refresh live state at the delivery boundary.** After the last remote
  mutation, query the authored-open PR set again, compare every live head with
  the then-current `main`, and re-read exact-head signature, CI, review, and
  publication state; an earlier observation or just-created PR URL proves
  nothing. Reconcile a changed count; reassess evidence after a base advance
  without automatically integrating or restarting checks. Complete the sweep
  only when the final receipt names the refresh time, current base SHA, exact
  open set, and per-branch `behind_by` result.

Every NemoClaw sweep, including plain `sweep`, uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Use this
ordered NemoClaw-specific readiness checklist; one matrix column represents
each authored open PR:

1. `CodeRabbit` - status plus every current actionable or paused-review finding.
2. `PR Review Advisor` - workflow-run URL, evaluated commit, blocker-gate
   result, and finding disposition.
3. `Main CI` - build, typecheck, CLI shards, unit and integration aggregates.
4. `Managed Images` - image builds, startup checks, publication identity, and
   exact all-agent managed-runtime activation.
5. `Self-hosted E2E` - selected suites, generic NVIDIA GPU lane, and exact-head
   qualification state.
6. `Security and Static Analysis` - CodeQL, ShellCheck, hashes, audits, and
   repository static checks.
7. `Governance` - DCO, verified signatures, commit/title policy, maintainer
   edits, and growth guardrails.
8. `Documentation Contract` - docs build/preview, CLI-installer parity,
   generated skills, and revision-bound documentation review when applicable.
9. The shared tail: `Branch currency`, `Human review`, `RFR status`, `RFM
   status`, `Overall status`, and `Next Action Item`.

Use [the lifecycle reference](references/issue-to-human-review.md) for the gate
criteria and recovery rules, including RFR (draft, non-draft/automation pending,
or ready for human review), RFM (never permission to merge), and E2E
applicability versus evidence.

- **Branch lines:** take CodeRabbit, Advisor and required checks from the PR's
  base branch. A PR on `v1` or another line without CodeRabbit or the Advisor
  reports those rows as not applicable, not pending. See
  [peer review](references/peer-review.md#read-the-prs-base-first).
- **External coordination:** do not request reviewers, mutate Project fields or
  post Slack announcements from a readiness label alone. Preserve explicit user
  authority and current repository policy. Post-merge/release/QA are separate.

During PR Repair, execute every contributor-owned `Next Action Item` until the
requested handoff target is reached. Parallelize independent
PRs in isolated worktrees when agent capacity permits, then refresh the matrix
from live exact-head evidence before learning or replenishing.

For a completed failure or missing evidence, classify the cause and next owner
under the lifecycle reference's repair, retry and base boundaries. Never add an
empty commit to bypass a maintainer decision. An external decision on one PR
does not prevent independent contributor work.

### 8.0 Repair rules

- **Scope lock.** Lock the PR to its accepted outcome before repairing it: an
  explicit maintainer scope comment, else the linked issue's acceptance
  criteria, else the PR description. Fix in this PR a real defect in that
  outcome, a regression, a security or credential risk or a broken recovery
  path, with regression coverage. Do not implement a valid finding outside it;
  record where it belongs in the handoff. Only a maintainer widens the lock. A
  finding showing the outcome itself is wrong stays in scope however late it
  arrives.
- **Stable candidate.** Keep the pushed head stable while its checks run.
  Being behind the base alone does not justify updating it; integrate only for
  a real conflict, a needed dependency or a repository rule. Do not push
  speculative, empty or cosmetic commits to restart checks.
- **Workflow approval.** Before handing back a waiting workflow, verify the
  head, the run and this account's permissions. Approve routine PR CI this run
  may approve and confirm it started; never ask a maintainer for an action this
  account can take. Approving a workflow run is not approving code, waiving a
  gate or merging.
- **No weakened checks.** Never weaken tests, raise budgets or limits, or bypass
  security or approvals. When a repository budget is exceeded, remove obsolete
  or redundant code and tests within scope while keeping meaningful coverage.

### 8.1 Investigate

1. **Read the PR first.** Prefer `gh` when authenticated:
   - `gh pr view <url-or-number> --repo NVIDIA/NemoClaw --comments`
   - `gh pr checks <url-or-number> --repo NVIDIA/NemoClaw`
   If `gh` is unavailable or unauthenticated, fall back to web fetch on the PR page.
   Look for **all** items in the [investigate checklist](references/repair.md#investigate-checklist).
   Never skip these:
   - **CodeRabbit review comments and nitpicks.** Read every finding, including nitpicks and comments outside the diff, and read pause notices, not only the status. Weigh each finding against the round it costs ([check-cycle §15](../../references/check-cycle.md#15-weigh-a-review-bot-finding-against-the-round-it-costs)); on a green head, challenge a minor or quick-win finding instead of pushing a fix.
   - **PR Review Advisor discovery is mandatory and separate from normal checks.** Find the latest `<!-- nemoclaw-pr-review-advisor -->` comment, compare its evaluated commit with `headRefOid`, and read `Require no Advisor blockers`; green `gh pr checks` does not prove the Advisor passed.
   - **Review bodies even when checks are green.** Inspect `gh pr view <pr> --json reviews,comments`, and read the latest comment of every thread rather than trusting `is_resolved`.
   - **CI/CD failures.** Classify scope before editing, and check for `conclusion: action_required` workflows that never created check runs.
   - **Approval / fork-runner state.** A `copy-pr-bot` runner-validation comment is a runner-approval gate, not a code defect.
2. **Check out the PR branch locally** - the agent may run `git checkout <branch>` (sync step).
3. **Fetch upstream** - `git fetch upstream` (sync step).
4. **Plan the work** - Collect scheduled feedback, classify findings, batch valid in-scope repairs, and integrate the actual base only when the upstream follow-up contract permits it.

### 8.2 Resolve

1. **Edit the conflicted or outdated files**  - the agent resolves conflict markers and updates code as needed (implementation step, same as §4).
2. **Update tests**  - if the resolution changes behavior, update test expectations (same as §4).
3. **Run tests**  - `npm test` from repo root. Fix any failures introduced by the resolution. Run full matrices serially across worktrees and do not run hooks concurrently in linked worktrees; see [lessons](references/lessons.md#tooling-and-local-validation).
4. **Stage and commit** - Add a signed, DCO-compliant follow-up commit for an already published PR. Do not amend away its reviewed remote head. Validate the committed candidate and use the upstream guarded publication procedure.

### 8.3 Integrate the base only when permitted

Follow current `.agents/skills/_shared/pr-follow-up.md` and the lifecycle
reference's base boundaries. Use the actual target branch, including a release
or stacked base. Prefer an allowed merge when a rebase would rewrite published
history. GitHub's rebase endpoint also loses
contributor signatures and is not an acceptable shortcut. Verify identity,
signatures, conflict resolution and focused validation after any integration.
If no method satisfies the current publication contract, report the precise
maintainer decision required rather than weakening the contract.

### 8.4 Guarded publication and completion communication

Use the guarded publication procedure in §6, preserving concurrent remote
commits. Stop on changed, unchanged-after-failure, or unknown state; do not
refresh a lease and retry blindly.

The legacy `sweep-maintain-pr.sh` cannot implement this contract and returns
`POLICY_HANDOFF` for NemoClaw. Continue with the upstream contributor stage owner;
that exit is neither a completed repair nor an external blocker.

Do not post a PR comment merely because a push, rebase, fix, or validation run
completed; follow the goal-gated communication and durable receipt rules above.
Add one sentence for a proven external exception without implying that the
failed suite passed. Before writing or posting a receipt, apply
[completion comment style](references/repair.md#completion-comment-style)
(shell-safe bodies, 2-4 sentences, no reviewer-ownership narration, example
shape) and the shared typography rules in
[contribution quality](../../references/contribution-quality.md).

**Re-read the PR after each push before declaring it done.** CodeRabbit often posts a fresh actionable review on the new head commit within minutes. For open-PR work, do one more read of the latest PR comments/checks after your push or rebase. If a new actionable comment appears, address it in the same thread instead of stopping early. Apply the [delayed CI follow-up and handled-comment reactions](references/repair.md#post-push-follow-up).

**Do not treat GitHub's `mergeStateStatus: BLOCKED` as proof the branch is still stale.** After a rebase/push, verify locally with `git merge-base --is-ancestor upstream/main HEAD`. If that succeeds, the branch already contains current `main`, and `BLOCKED` usually means required checks or review state rather than "out of date".

For `gh` versus app permission failures and auth checks, read
[lessons](references/lessons.md#github-tooling) (section: GitHub tooling).

## Trigger phrases

Say one of these so the agent applies this skill:

- **"repair"** or **"Kokoro repair"** - build the NemoClaw readiness matrix and repair every contributor-owned open-PR item without opening a new PR.
- **"launch"** or **"Kokoro launch"** - run PR Repair first, then fill eligible missing slots.
- **"sweep"** - compatibility alias for `repair` when the active context identifies NemoClaw.
- **"sweep and replenish"** - compatibility alias for `train`.
- **"deep batch"** - pick 10 substantial NemoClaw issues by default and run the full PR recipe end-to-end for each.
- **New PR recipe:** "Pick the next NemoClaw issue and do the full PR recipe.", "Next NemoClaw PR: find an issue, implement, and prepare branch, commit (with sign-off), and PR.", "Follow the NemoClaw PR recipe.", "Contribute to NemoClaw."
- **Open PR (§8):** "Fix conflicts on this NemoClaw PR: <link>", "Update this NemoClaw PR: <link>".
