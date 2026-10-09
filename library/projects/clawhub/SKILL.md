---
name: clawhub-pr-contribution
description: >-
  Contribute PRs to openclaw/clawhub. Pick ClawHub issues, create merge-ready
  PRs, or sweep existing ClawHub PRs through CI/review feedback using the
  repo's Bun + Convex workflow. Use when the user wants to contribute to
  ClawHub, pick issues, do a ClawHub PR, fix or sweep open ClawHub PRs/MRs,
  address bot reviews, fix CI, says "follow the ClawHub PR recipe", or uses
  the one-word trigger "sweep" when the active repo/thread context identifies
  ClawHub.
---

# ClawHub PR Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

When the user asks to contribute to ClawHub, pick an issue, or "follow the recipe", do the following in order. **Before making any code changes:** inspect remotes, sync the repo, and create the branch; **then** implement the fix.

**Repo:** [openclaw/clawhub](https://github.com/openclaw/clawhub) - the public skill registry for OpenClaw, built with TanStack Start, Convex, and a Bun-based CLI/workspace layout.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Pulsar common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Pulsar deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Pulsar command does not allow.

- **Triage:** `.agents/skills/sentry-fix-issues`
- **Implement and test:** `.agents/skills/convex-test`, plus the `convex-*` skill for the touched area
- **PR and publish:** `.agents/skills/clawhub-pr-maintainer`
- **Review:** `.agents/skills/autoreview`, `.agents/skills/convex-reviewer`

## Shared execution guardrails

Apply the shared [execution guardrails](../../references/execution-guardrails.md). Project deltas:

- **Respect ClawHub's contribution boundary.** Bug fixes and focused improvements are fine; for new features or architectural changes, align in `#clawhub` on Discord first.
- **Do not add published skills into repo source as product content.** ClawHub-hosted skills belong in the registry and should be uploaded/published through the CLI, not committed under a repo `skills/` directory as app content.
- **Merge-ready means more than green checks.** Treat a PR as ready only when CI is green or explained, bot and human actionable comments are handled on the current head, the Greptile score is understood, the PR body is truthful, and stale/out-of-date/conflict state is resolved or explicitly blocked.
- **Include changelog/docs release notes when maintainers repeatedly add them.** For user-visible docs, scanner, CLI, auth, publish, or moderation changes, check the repo's changelog/release-note convention and update it when appropriate.

Before implementing or declaring a PR ready, read the closed-loop quality loop
and merge-probability lessons in [references/lessons.md](references/lessons.md).

## 1. Pick an issue

- Prefer well-scoped issues from [openclaw/clawhub issues](https://github.com/openclaw/clawhub/issues).
- Prefer issues whose success criteria can be proven with focused tests, a screenshot/browser smoke, a Convex function check, or CLI/runtime evidence. Avoid issues where "done" depends on hidden product direction unless the user explicitly wants that risk.
- Prefer high-signal issue shapes: exact error output, broken command/workflow, missing docs with a clear reader, stale generated artifact, security hardening seam, or a small UI/data behavior gap with an obvious regression test.
- Prefer issues where the PR can include accepted proof: focused tests, exact CI aliases, screenshots/DOM checks, isolated e2e evidence, production-data dry-run counts, or a clearly documented "not configured locally" caveat.
- Be cautious with broad product-policy, scanner, or trust-surface issues unless the scope can be narrowed to a specific endpoint, UI route, doc, or dry-run path. Maintainers accept larger changes when the PR states what intentionally did **not** change.
- Prefer `gh` for issue and PR discovery. Run `gh auth status` first. If auth is healthy, use:
  - `gh issue list --repo openclaw/clawhub --state open --limit 100`
  - `gh issue view <number> --repo openclaw/clawhub`
  - `gh pr list --repo openclaw/clawhub --author deepujain --state open`
- Read the full issue before choosing it. Check the body, comments, linked PRs, and any maintainer guidance.
- Do not pick an issue that already has an active PR unless the user explicitly asks to work on that PR.
- Search for overlapping work before starting:
  - `gh search prs --repo openclaw/clawhub '<issue-number> in:title,body' --state open`
  - Also search by route name, package name, or error text when the issue touches a hot area such as `convex/`, `packages/clawhub/`, or shared browse/detail UI.
- Check the user's open PRs before choosing the issue and avoid files already touched by those PRs unless the user asks to work on that exact PR.
- Use repo docs to confirm intent when needed:
  - `AGENTS.md` for repo rules and release/deploy notes
  - `CONTRIBUTING.md` for setup and validation expectations
  - `docs/manual-testing.md` for CLI and smoke-test flows

## 2. Sync and create branch (before any code changes)

**Do this before making any fixes.** Check remotes first, then branch from the canonical `main`: `origin/main` when `origin` points to `openclaw/clawhub`; otherwise add `upstream` as `git@github.com:openclaw/clawhub.git` and use `upstream` in place of `origin` below.

```bash
cd /Users/dejain/nvidia/oss/clawhub
git status
git branch
git remote -v
git fetch origin
git checkout main
git pull origin main
git checkout -b fix/NNNN-short-description
```

If there are uncommitted changes, stash only if needed, then reapply after creating the new branch.

## 3. Implement (only after the new branch exists)

- Make only the changes needed for the issue.
- Follow the repo's existing TypeScript, Bun, and file-layout patterns.
- Keep UI changes aligned with the existing ClawHub design language unless the issue explicitly asks for a redesign.
- If you touch `packages/clawhub/`, treat it as a user-facing CLI surface and verify both source tests and built-artifact checks.
- If you touch CLI release behavior, update `CHANGELOG.md`, package metadata/lockfile when needed, and verify package-local commands such as `bun run --cwd packages/clawhub verify`, `bun clawhub --cli-version`, and relevant `--help` output.
- If you touch `convex/`, follow the repo's data-access guardrails from `AGENTS.md`:
  - Prefer `.withIndex()` over `.filter()` for indexed lookups.
  - Avoid full-table scans and looped large-doc reads.
  - Use `readCanonicalStat()` when reading migrated skill stat fields.
  - Use `applySkillStatDeltas()` when updating migrated stat values.
- If the change depends on a real Convex function, local auth, or publish/install behavior, gather real execution evidence instead of relying on code inspection alone.
- For UI, upload/publish/auth/security, public API/schema, or generated Convex changes, apply the surface rules in [references/lessons.md](references/lessons.md#surface-specific-implementation).

## 4. Validation

Start with the narrowest relevant validation for the changed area (see
[focused checks by change type](references/lessons.md#focused-checks-by-change-type)),
then run these before pushing or declaring the work done:

```bash
cd /Users/dejain/nvidia/oss/clawhub
bun run lint
bun run test
bun run build
bun run ci:static
bun run ci:unit
bun run ci:types-build
bunx tsc --noEmit
bunx tsc -p packages/schema/tsconfig.json --noEmit
bunx tsc -p packages/clawhub/tsconfig.json --noEmit
```

Additional checks when relevant:

- If `packages/clawhub/` changed: `bun run --cwd packages/clawhub verify`
- If package/artifact behavior changed: `bun run ci:packages`
- If HTTP/API behavior changed: `bun run ci:e2e-http`
- If local-auth, publish lifecycle, or major UI behavior changed: run the relevant Playwright smoke/local-auth workflow or record why an isolated runner was used instead.
- If Convex deploy/contract-sensitive code changed: `bun run verify:convex-contract`
- If UI behavior changed: include screenshots and run the most relevant manual or Playwright smoke flow
- If autoreview is available: run `.agents/skills/autoreview/scripts/autoreview --mode branch --base origin/main` or the repo-appropriate invocation, fix accepted findings, and record the clean result or exact tool failure.

If the full suite has unrelated pre-existing failures, say so plainly and record exactly what passed and what did not.

### Readiness categories

Use these ordered categories in the shared readiness matrix, refreshed against
current workflows and PR checks:

1. CI and catalog contracts: static, unit, packages, types-build, e2e-http,
   playwright-smoke, playwright-local-auth (including shards),
   claws-openclaw-contract, and Catalog Feed Schema Version Guard.
2. Security: applicable CodeQL and Secret Scanning checks.
3. Preview and runtime proof: applicable Preview Proof, Deploy Test, Reserve
   Test, and evidence for the changed UI, API, or CLI boundary. Distinguish
   optional/manual workflow conditions from required proof.
4. Review evaluators: current ClawSweeper, Greptile, Aisle, other configured
   review systems, and disposition of their findings. Read separate evaluator
   runs when they are absent from the PR check rollup.

Append the shared universal tail, including human review. Do not infer readiness
from a missing, skipped, or approval-gated check.

## 5. Commit

- Use a conventional commit message such as `fix: ...`, `feat: ...`, `docs: ...`, or `chore: ...`.
- Keep the commit scoped to the actual fix files. Never commit `PR_*_body.md` files; run `git status --short` before commit.
- Use the correct author identity: `Deepak Jain <deepujain@gmail.com>`.
- Prefer explicit author config and `--no-verify` to avoid unwanted trailers or hook noise.

```bash
cd /Users/dejain/nvidia/oss/clawhub
git add <changed-files>
git -c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" commit --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m 'fix: short summary

Fixes #NNNN'
```

If the commit message or author needs correction, amend it before pushing.

## 6. Push and open PR

Push the branch yourself unless the user explicitly wants commands only. From the canonical repo use `git push --no-verify --set-upstream origin <branch>`; from a fork, push to the fork remote and target `openclaw/clawhub:main`.

```bash
cd /Users/dejain/nvidia/oss/clawhub
gh pr create --repo openclaw/clawhub --base main --head <github-username>:<branch> --title 'fix: short summary (Fixes #NNNN)' --body-file PR_NNNN_body.md
```

Create `PR_NNNN_body.md` locally when opening the PR. Do **not** commit it. The body covers: the problem, why this is the right fix, what changed, what did not change, exact validation commands, screenshots for UI changes, any Convex/deploy/manual-release note, and bot/review notes (accepted autoreview/ClawSweeper/Copilot/Vercel findings fixed, remaining non-actionable caveats, or why a check could not run locally). For non-trivial PRs use `## Summary`, `## What changed`, `## Validation` / `## Verification`, and `## Review Notes`.

Merging to `main` does **not** deploy production. Production deploys and CLI npm releases are manual GitHub Actions workflows.

## 7. Existing PR URL: inspect, fix, and update the same PR

A ClawHub PR URL means work on the existing branch, not a replacement PR. An author PR-list URL (`https://github.com/openclaw/clawhub/pulls/deepujain`, `https://github.com/openclaw/clawhub/pulls?q=is%3Apr+author%3Adeepujain`) or wording like "open MRs", "my open PRs", or "sweep the open ClawHub PRs" means the **full open-PR sweep** across every currently open PR for that author in `openclaw/clawhub`.

Every ClawHub sweep uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Identify
Greptile, AI review connectors, CodeRabbit, Aisle, Vercel, security-review bots,
and human reviewers separately in `Review Comments`. Reconcile departed PRs as in
[contribution-queues.md](../../references/contribution-queues.md) and record
lessons per [continuous-learning.md](../../references/continuous-learning.md);
include a departed-PR table before the open-PR table whenever anything merged or
closed since the previous sweep.

For each PR:

1. Read it: `gh pr view <url-or-number> --repo openclaw/clawhub --comments` and `gh pr checks <url-or-number> --repo openclaw/clawhub`. If bot feedback is incomplete, fetch `gh api repos/openclaw/clawhub/pulls/<number>/reviews`, `gh api repos/openclaw/clawhub/pulls/<number>/comments --paginate`, and `gh api repos/openclaw/clawhub/issues/<number>/comments --paginate`.
2. Look for: human review comments; bot comments from Greptile, AI review connectors, CodeRabbit, Aisle/security reviewers, or similar tools; failing CI checks; conflict / out-of-date state; mismatches with `AGENTS.md`, `CONTRIBUTING.md`, or the CI workflow; Greptile `Confidence Score: N/5` (below 5/5 means read the full summary and fix the concrete findings); and the newest stale/assigned-stale comment versus the newest author status comment.
3. Check out the branch, fix every **actionable** comment or CI failure you can address safely, run the relevant validations, rebase on current `main` if stale, and push back to the same PR branch.
4. If a CI failure is stale or unrelated to the current head, rerun or retrigger it when possible. If the token cannot rerun jobs, use the least-invasive safe fallback only when clearly justified.
5. If a stale/assigned-stale comment is newer than the latest author status comment, treat it as an action item even when no code change is needed: verify whether current `main` still lacks the PR fix, confirm CI/review state, then post a fresh keep-open/status comment with that evidence.
6. Leave a short PR comment on branches you changed or retriggered saying what changed and what validation passed.
7. Add a `rocket` or `heart` reaction to each review/bot comment only after the requested action is actually addressed on the current head. Do not react to unresolved or merely acknowledged action items.
8. Re-check CI and comments after pushing. If checks are still running, say "rerunning" with the exact pending/failing check names rather than calling the PR green.

Keep reviewer-facing comments short, concrete, and human.

## Trigger sentence

- **"sweep"** (when the active repo/thread context identifies ClawHub.)
- **"Pick the next ClawHub issue and do the full PR recipe."**
- **"Follow the ClawHub PR recipe."**
- **"Fix this existing ClawHub PR."**
