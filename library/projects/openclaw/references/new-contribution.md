# OpenClaw new-contribution recipe

Commit, push, and validation rules stay in the adapter because repair uses them too.

When the user asks to contribute a PR, pick the next issue, or "follow the recipe", do the following in order. **Before making any code changes:** switch to main, pull from upstream, create the new branch; **then** implement the fix.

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
- Before picking an issue, name the **real behavior proof** command or steps and probe the authorized host for what they need (e.g. `docker info` and a `psql` connection for PostgreSQL; UI build capacity and a browser for Control UI). Skip candidates whose required flow cannot run; name the missing prerequisite and exact access needed in the first hand-back.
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
- **Avoid files** already touched by the contributor account's open PRs (e.g. if a voice-call or pre-commit PR is open, do not touch those files).
- **Prefer `gh` for issue and PR discovery.** Run `gh auth status` first. If auth is healthy, use:
  - `gh issue list --repo openclaw/openclaw --state open --limit 100`
  - `gh issue view <number> --repo openclaw/openclaw`
  - `gh pr list --repo openclaw/openclaw --author {{you.github}} --state open`
- **Fallback when `gh` is unavailable or unauthenticated:** use web fetch/search to inspect issues and the contributor account's open PRs.
- **Read the full issue before choosing it.** Check the issue body, comments, linked PRs, referenced commits, and any maintainer guidance.
- **Do not pick an issue that already has an active PR** unless the user explicitly asks to work on that existing PR.
- **Explicitly search PRs by issue number before picking it.** Run `gh search prs --repo openclaw/openclaw '<issue-number> in:title,body' --state open` so you do not miss already-open work that does not share the exact title.
- **Search beyond the issue number.** Search PRs by issue number, title keywords, error text, and affected subsystem/file names before starting.
- **Check overlapping open PRs** when the issue touches hot files or shared subsystems so we do not duplicate work or walk into avoidable conflicts.
- If GitHub search rate limits or access issues prevent full de-duplication, say so plainly and prefer candidates with the strongest label/proof signal rather than guessing that an issue is unclaimed.
- Fetch issue details if needed to confirm scope.
- **Run commands yourself** where possible (git, pnpm, tests); only ask the user to run when auth or an interactive prompt is required (e.g. `git push` to their fork, or a local `pre-commit` that needs their env).

## 2. Switch to main, rebase, create branch (before any code changes)

**Do this before making any fixes.** Switch to main, update from upstream, then create the feature branch. Only after the new branch exists should any code be changed. Prefer **running these commands in the agent environment** (e.g. `run_terminal_cmd`) instead of asking the user to copy-paste.

```bash
cd {{you.checkouts}}/worktrees/openclaw/openclaw
git fetch upstream
git checkout main
git pull upstream main
git checkout -b fix/NNNNN-short-description
```

If there are uncommitted changes on the current branch: `git stash push -m "description" -- path/` then run the commands above, then `git stash pop` after creating the new branch so the changes are applied on the new branch (then implement or complete the fix).

## 3. Implement (only after the new branch is created)

- Make only the changes needed for the issue; keep scope clear.
- No edits to files that would conflict with the user's other open PRs.
- Match the shape that is getting merged now: fix the production path, add adjacent regression coverage, and avoid opportunistic cleanup unless it is required for correctness.

## 6. PR description (markdown file)

- Create a file in the repo: `PR_NNNNN_body.md` (e.g. `PR_39094_body.md`). **Do not add or commit this file**  - it is for copy-paste only.
- Use the body structure in the adapter's PR body section.
- **In the same response as the implement + commit steps**, tell the user: (1) Commit command (only fix files). (2) Push command. (3) "PR description is in `PR_NNNNN_body.md`  - open it, Select All, Copy, paste into the GitHub PR description when you open the PR." So the user gets everything in one go without asking again.

## 7. Open the PR

- From the user's fork branch to `openclaw/openclaw` `main`.
- **Prefer `gh` when authenticated.** Run `gh auth status` first.
- **PR create command (preferred):**

```bash
cd {{you.checkouts}}/worktrees/openclaw/openclaw
gh pr create --repo openclaw/openclaw --base main --head {{you.github}}:<branch> --title 'fix: short summary (Fixes #NNNNN)' --body-file PR_NNNNN_body.md
```

Replace `<branch>` and `#NNNNN` with the actual branch and issue number. The agent should run this directly when `gh auth status` is healthy.
- **Fallback if `gh` auth is broken or unavailable:** provide the deep link and PR body path so the user can open it manually.
- **Deep link:** Always provide a clickable URL that opens the "New PR" page with branches pre-selected:
  `https://github.com/openclaw/openclaw/compare/main...<github-username>:openclaw:<branch>?expand=1`
  Replace `<github-username>` with the configured GitHub username and `<branch>` with the actual branch name.
- Link "Closes #NNNNN" in the description.
- Use the contents of `PR_NNNNN_body.md` as the PR description.
- After opening the PR, immediately inspect live CI and review/bot comments. If checks or bot reviews appear quickly and are actionable, fix them before handing off. Do not treat "PR created" as finished when the platform has already produced feedback.

## Trigger sentences for new work

- **"Pick the next openclaw issue and do the full PR recipe."**
- **"Next openclaw PR: find an issue, implement, and prepare branch, commit, and PR body."**
- **"Follow the openclaw PR recipe for the next issue."**
