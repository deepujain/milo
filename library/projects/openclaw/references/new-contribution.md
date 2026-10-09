# OpenClaw new-contribution recipe (inactive)

OpenClaw is in the cold vault. Read this file only when the user explicitly
restores new-contribution work. Issue selection stays in the adapter's
`## 1. Pick an issue` section; commit, push, and validation rules stay in the
adapter because repair uses them too.

When the user asks to contribute a PR, pick the next issue, or "follow the recipe", do the following in order. **Before making any code changes:** switch to main, pull from upstream, create the new branch; **then** implement the fix.

## 2. Switch to main, rebase, create branch (before any code changes)

**Do this before making any fixes.** Switch to main, update from upstream, then create the feature branch. Only after the new branch exists should any code be changed. Prefer **running these commands in the agent environment** (e.g. `run_terminal_cmd`) instead of asking the user to copy-paste.

```bash
cd /Users/dejain/nvidia/oss/worktrees/openclaw/openclaw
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
cd /Users/dejain/nvidia/oss/worktrees/openclaw/openclaw
gh pr create --repo openclaw/openclaw --base main --head deepujain:<branch> --title 'fix: short summary (Fixes #NNNNN)' --body-file PR_NNNNN_body.md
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
