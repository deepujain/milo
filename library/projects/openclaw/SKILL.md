---
name: openclaw-pr-contribution
description: >-
  Repair existing OpenClaw PRs through scoped CI, review, and conflict fixes.
  OpenClaw is repair-only by user decision: excluded from Train and Launch,
  with no new PRs or issue discovery unless the user explicitly re-enables them.
---

# OpenClaw PR Contribution Recipe

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Warp Speed common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Warp Speed deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Warp Speed command does not allow.

- **Triage:** `.agents/skills/tag-duplicate-prs-issues` (overlap check), `.agents/skills/clawsweeper`, `.agents/skills/security-triage`; `skills/gh-issues` for candidate selection only
- **Research:** `.agents/skills/openclaw-debugging`
- **Implement and test:** `.agents/skills/openclaw-testing`, `.agents/skills/test-audit`
- **PR and publish:** `.agents/skills/openclaw-pr-maintainer`, `.agents/skills/openclaw-changelog-update`
- **CI and repair:** `.agents/skills/openclaw-ci-limits`, `.agents/skills/openclaw-repair-sweep`
- **Review:** `.agents/skills/autoreview`

## Cold vault: repair only

User decision, 2026-09-25: put OpenClaw in the cold vault, stop new PRs, and remove it from
Train and Launch. Keep existing authored open PRs in `Warp Speed repair all` and
`Warp Speed repair openclaw`. This overrides the contribution recipes below.

- Exclude OpenClaw from `train all`, `launch all`, and their aliases. A generic
  Train or Launch request does not re-enable it.
- Do not discover new issues, replenish slots, publish parked candidates, or
  create replacement PRs. Issue selection (section 1) and the
  [new-contribution recipe](references/new-contribution.md) are inactive unless
  the user explicitly restores new-contribution work.
- Repair concrete current-head CI, review, or conflict defects on active PRs.
  Reuse valid proof and record exact external blockers; do not spend repeated
  review cycles or long CI waits on unchanged maintainer-owned gates.
- The former target of 20 is inactive. Report active PR count and repair state,
  not missing replenishment slots. Do not close existing PRs without instruction.

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

## Shared execution guardrails

Apply the shared [execution guardrails](../../references/execution-guardrails.md). Project deltas:

- **Merge-ready means more than green checks.** Treat a PR as ready only when CI is green or explained, bot and human actionable comments are handled on the current head, the Greptile score is understood, the PR body is truthful, and stale/out-of-date state is resolved or explicitly blocked.

Before changing a PR, read the closed-loop quality loop in
[references/lessons.md](references/lessons.md#closed-loop-mr-quality-loop).

## Readiness categories

Use these ordered categories in the [shared readiness receipt](../../references/sweep-output-contract.md), with applicability and current-head evidence from the live repository policy:

| Category | Checks included |
| --- | --- |
| CI | Applicable hosted workflows and aggregate gates; distinguish failed, pending, skipped, and unavailable jobs. |
| Automated review | Current-head ClawSweeper, Greptile, security review, and required autoreview findings and their disposition. |
| Local and real behavior proof | Focused regression and relevant broad validation, the execution environment, and any remaining real CLI, gateway, model, or UI proof requirement. |
| Contribution and delivery | Scope and contribution-policy compliance, truthful PR body and evidence, signed delivery, and verified remote head. |

Append the shared universal tail in its exact order: Branch currency, Human review, RFR Status, RFM Status, Overall Status, Next Action Item. These categories organize evidence; they do not turn mock-based tests into real behavior proof or pending automation into passed gates.

## 1. Pick an issue

- Prefer low-hanging, well-scoped issues from [openclaw/openclaw issues](https://github.com/openclaw/openclaw/issues).
- Optimize for **merge probability**, not just importance. Recent merged OpenClaw PRs skew toward small, bounded fixes with clear proof, low blast radius, and little maintainer-policy ambiguity.
- When the user asks for **size M** or **size L/XL** (or "excess"), prefer issues that will produce a medium or larger PR (e.g. multi-file, config + wiring, or non-trivial logic).
- Prefer issues whose success criteria can be proven with focused tests or clear runtime evidence. Avoid starting issues where "done" depends on hidden maintainer judgment unless the user explicitly wants that risk.
- Prefer high-signal issue shapes: exact error output, missing docs with a clear target audience, broken command/workflow, stale generated artifact, security hardening seam, or a small behavior gap with an obvious regression test.
- Prefer issue labels that imply a bounded patch:
  - `clawsweeper:queueable-fix`
  - `clawsweeper:fix-shape-clear`
  - `clawsweeper:source-repro`
  - `issue-rating: 🦞 diamond lobster`
  - `issue-rating: 🐚 platinum hermit`
- Prefer issue shapes that match recently merged PRs:
  - `size: XS/S/M` style fixes
  - one subsystem, one bug, one proof path
  - fix + narrow regression test
  - config/schema/docs mismatches with an obvious source of truth
  - routing/state bugs where the bad branch is easy to isolate and assert
- Prefer issues where you can produce **real local proof** without private production access: source-level runtime probes, isolated local gateway startup, real WebSocket/client repros, local CLI subprocess repros, or platform-specific local behavior with exact commands.
- Prefer issues whose likely diff is **source + adjacent tests**, with docs/generated artifacts added only when the behavior/config/security surface actually changes.
- Prefer issues with **no assignee**, no maintainer-only ownership signals, and no evidence that another author is already actively carrying the fix.
- Avoid issues labeled or shaped like:
  - `clawsweeper:no-new-fix-pr`
  - `clawsweeper:needs-maintainer-review`
  - `clawsweeper:needs-product-decision`
  - `clawsweeper:needs-security-review`
  - `clawsweeper:needs-live-repro`
  - `clawsweeper:needs-info`
  - `clawsweeper:linked-pr-open`
  - `maintainer`
- Treat `P1` issues carefully. A `P1` with policy/security/repro ambiguity is often **less mergeable** than a crisp `P2`/`P3` with a narrow source-level fix.
- **Avoid files** already touched by the user's open PRs (e.g. if a voice-call or pre-commit PR is open, do not touch those files).
- **Prefer `gh` for issue and PR discovery.** Run `gh auth status` first. If auth is healthy, use:
  - `gh issue list --repo openclaw/openclaw --state open --limit 100`
  - `gh issue view <number> --repo openclaw/openclaw`
  - `gh pr list --repo openclaw/openclaw --author {{you.github}} --state open`
- **Fallback when `gh` is unavailable or unauthenticated:** use web fetch/search to inspect issues and the user's open PRs.
- **Read the full issue before choosing it.** Check the issue body, comments, linked PRs, referenced commits, and any maintainer guidance.
- **Do not pick an issue that already has an active PR** unless the user explicitly asks to work on that existing PR.
- **Explicitly search PRs by issue number before picking it.** Run `gh search prs --repo openclaw/openclaw '<issue-number> in:title,body' --state open` so you do not miss already-open work that does not share the exact title.
- **Search beyond the issue number.** Search PRs by issue number, title keywords, error text, and affected subsystem/file names before starting.
- **Check overlapping open PRs** when the issue touches hot files or shared subsystems so we do not duplicate work or walk into avoidable conflicts.
- If GitHub search rate limits or access issues prevent full de-duplication, say so plainly and prefer candidates with the strongest label/proof signal rather than guessing that an issue is unclaimed.
- Fetch issue details if needed to confirm scope.
- **Run commands yourself** where possible (git, pnpm, tests); only ask the user to run when auth or an interactive prompt is required (e.g. `git push` to their fork, or a local `pre-commit` that needs their env).

## Change scope

- Do not rely on code reading or AI intuition alone for runtime-, install-, network-, onboarding-, or integration-sensitive issues. Gather real execution evidence that matches the reported workflow before opening or updating a PR.
- When the change affects user-facing behavior, config validation, security boundaries, docs, or generated policy/schema artifacts, update the directly-related docs/generated files in the same PR. Do not add broad docs/changelog churn for internal-only fixes.

## Build and test locally

- Run the relevant build/test commands before commit and before pushing a PR update.
- Follow the validation style recent merged PRs are using:
  - one focused `node scripts/run-vitest.mjs ...` command covering the touched files or subsystem
  - one **real behavior proof** command using production code paths where practical (for example `tsx --eval`, `node --import tsx --input-type=module`, isolated local gateway startup, real `ws` client, real CLI subprocess, or a local platform/runtime repro)
  - `git diff --check`
  - targeted format/lint/build/docs/schema checks for the files or subsystem you touched
- For config/schema changes, run `pnpm run config:schema:check`, and if needed `pnpm run config:schema:gen`, before pushing so CI does not fail on stale generated output.
- If the full suite reproduces **pre-existing unrelated failures** in the current environment, do not pretend the suite is green. Record the exact failing files/tests, run the narrowest relevant validation for the changed area, and keep both facts in the PR body.
- If you cannot produce meaningful validation evidence, say so plainly and do not present the PR as fully validated.
- For environment-sensitive, external CLI, docs/schema, or extension work, and for the CI lanes reviewers expect, read [validation detail](references/lessons.md#validation-detail).

## Commit

- **Commit only the fix files.** Do **not** add or commit `PR_NNNNN_body.md`; keep it untracked.
- **Author:** {{you.name}} &lt;{{you.email}}&gt; (never your computer username).
- **Message:** Conventional style. Example: `fix(scope): summary` or `feat(scope): summary`, then body, then `Fixes #NNNNN`. No coding-agent attribution in the message. Use **single quotes** for the commit message in shell commands to avoid zsh history expansion (e.g. `!`).
- **Always include author in git commit commands:** When generating any `git commit` or `git commit --amend` command, always add:
  `-c user.name="{{you.name}}" -c user.email="{{you.email}}"`
  Example: `git -c user.name="{{you.name}}" -c user.email="{{you.email}}" commit --no-verify -m 'message'`
- **How to avoid host-added tool attribution and a wrong author:**
  - Prefer the user's **commit script** from a normal (external) terminal:
    `{{you.checkouts}}/commit.sh "your message"`
  - Or run `git commit` (and any `git commit --amend`) in an **external** Terminal with:
    `git -c user.name="{{you.name}}" -c user.email="{{you.email}}" commit -m "..."`
  - If the host mutates amended commit messages, use **git plumbing** so the host cannot alter the message:
    - Get message: `git log -1 --format=%B`
    - Rewrite: `TREE=$(git rev-parse HEAD^{tree}); PARENT=$(git rev-parse HEAD^); export GIT_AUTHOR_NAME="{{you.name}}" GIT_AUTHOR_EMAIL="{{you.email}}"; NEW=$(echo "$MSG" | git commit-tree $TREE -p $PARENT -m "$MSG"); git reset --hard $NEW`

## Push

- First push: `git push --no-verify --set-upstream origin <branch>`
- After rewriting history: add `--force-with-lease`

## PR body

Keep it concise, factual, and command/evidence driven, following recent merged PRs:

- `## Summary`, with optional `Fixes #NNNNN` or superseded/replaced PR context when true
- `## Testing` / `## Tests and validation` / `## Verification`
- `## Real behavior proof`: behavior addressed, real environment tested, exact command or steps run after the patch, evidence after the fix, observed result, what was not tested, and proof limitations or environment constraints when relevant
- `## Risk` / `## Risks`
- optional `## Current review state` when the branch has a known proof gap, unrelated CI failure, or maintainer-only decision still pending

See [PR body detail](references/lessons.md#pr-body-detail) for section content. Review PR bodies and replies for concise, natural prose while preserving issue numbers, commands, evidence, and exact claims. Use the Warp Speed `humanizer` skill at `library/skills/humanizer/SKILL.md` for this pass. It is a writing aid, not an upstream publication gate.

## Existing PR: user gives URL -> take actions

When the user shares a PR URL, it means there is something to act on: reviewer comments, CI/CD failures, merge conflicts, or a requested rebase. **Read the PR page first** to find out what needs attention before assuming "just rebase". Use that PR branch; do not open a replacement PR unless the user explicitly asks for one.

An OpenClaw author PR-list URL (`https://github.com/openclaw/openclaw/pulls/{{you.github}}`, `https://github.com/openclaw/openclaw/pulls?q=is%3Apr+author%3A{{you.github}}`) or wording like "open MRs", "my open PRs", or "sweep the open PRs" means the **full open-PR sweep** across every currently open PR for that author in `openclaw/openclaw`. Do **not** answer it with only a link summary.

Every OpenClaw sweep uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Identify
Greptile, AI review connectors, CodeRabbit, Aisle, security-review bots, and
human reviewers separately in `Review Comments`. Reconcile departed PRs as in
[contribution-queues.md](../../references/contribution-queues.md) and record
lessons per [continuous-learning.md](../../references/continuous-learning.md);
include a departed-PR table before the open-PR table whenever anything merged or
closed since the previous sweep.

For each PR:

1. **Read the PR first.** `gh pr view <url-or-number> --repo openclaw/openclaw --comments` and `gh pr checks <url-or-number> --repo openclaw/openclaw`. `gh pr view --comments` is not enough: always check review summaries **and** inline comments via `gh api` (`repos/openclaw/openclaw/pulls/<number>/reviews` and `repos/openclaw/openclaw/pulls/<number>/comments`) before declaring a PR comment-clean. If `gh` is unavailable or unauthenticated, fall back to reading the PR page via web fetch.
2. Inspect reviewer comments and requested changes; CodeRabbit, AI review connector, `greptile-apps`, Aisle, and other bot comments; the Greptile confidence score; failing CI/CD checks; conflict / out-of-date state; and the newest stale/assigned-stale bot or maintainer comment timestamp versus the newest author status comment timestamp. See [open-PR repair detail](references/lessons.md#open-pr-repair-detail) for narrower signals.
3. Check out the PR branch, rebase on upstream main if needed, and fix every **actionable** comment, conflict, or CI failure you can address safely. Run the relevant validation locally before pushing, then push the branch yourself unless the user explicitly wants commands only.
4. If a CI failure is stale or unrelated to the current head, rerun or retrigger it when possible. If the token cannot rerun jobs, use the least-invasive safe fallback (for example a no-op retrigger commit) only when that is clearly justified.
5. If a stale/assigned-stale comment is newer than the latest author status comment, treat it as an action item even when no code change is needed: verify whether current `main` still lacks the PR fix, confirm CI/review state, then post a fresh keep-open/status comment with that evidence.
6. Leave a short reviewer-facing PR comment on branches you changed or retriggered. Prefer `gh` when auth is healthy:

```bash
cd {{you.checkouts}}/worktrees/openclaw/openclaw
gh pr comment <url-or-number> --repo openclaw/openclaw --body 'Rebased on main. Addressed the review comments and reran the relevant tests locally. Should be good to go!'
```

7. Re-read the PR after each push before declaring it done. Fresh bot comments or new checks often appear on the new head commit.

If `gh` auth is broken or unavailable, provide the comment for the user to paste. Keep it 2-4 sentences, human-sounding, a touch of humor is fine. Apply the PR body writing pass to that final comment, preserving the issue number, test results, and branch-status facts.

Additional rules for open-PR work:

- Use shell-safe `gh pr comment` bodies. Prefer plain single-quoted text without backticks or command substitution, or write the body to a file first.
- PR comments should be reviewer-facing: what changed, what relevant validation passed, and whether it is ready for another look.
- Treat AI review connector and `greptile-apps` comments as first-class review input: inspect them explicitly, separate actionable suggestions from summaries, and only ignore a bot comment when it is purely informational or already satisfied by the current head.
- When ClawSweeper asks for better real behavior proof or narrower risk framing, update the PR body with exact commands, evidence, and proof limits; do not answer only with a vague "addressed" comment.
- For Greptile Summary comments, extract `Confidence Score: N/5` when present. Treat scores below 5/5 as a signal to read the full summary and fix the concrete findings. Do not equate GitHub's green check mark with a 5/5 Greptile score: green checks mean CI/status checks passed, while the Greptile score is review confidence.
- When a specific review comment is clearly addressed, add a lightweight reaction on that comment (prefer `rocket` for "fixed/pushed"; `heart` is also acceptable if the user asked for that convention). Only react when the comment is **actually handled on the current branch head**. Do not use reactions as placeholders for "probably fixed" or "I plan to fix this next."
- Do not narrate reviewer ownership in PR comments. Avoid phrases like "maintainer-requested", "reviewer-requested", "per review", or "addressed X's feedback" unless public attribution is explicitly needed. Just state the change directly.

## Trigger sentence (for the user)

- **"sweep"** (when the active repo/thread context identifies OpenClaw.)
- **"Sweep my open OpenClaw MRs."**
- **"Handle my open OpenClaw PRs."**
- **Share the OpenClaw open-PR list URL** and the agent should treat it as the full PR sweep request.
- New-contribution triggers are listed in [references/new-contribution.md](references/new-contribution.md).
