# OpenClaw contribution lessons

Detailed lessons moved from the OpenClaw adapter. Read the section that matches
the current repair or validation decision.

## Closed-loop MR quality loop

Use this loop to write MRs that are more likely to pass bot review, CI, and maintainer scrutiny without repeated human intervention:

1. **Prove the issue shape before editing.** Identify the failing path, user-visible symptom, or missing guard. If the issue is vague, reproduce with the narrowest command, test, or code path inspection that turns it into a concrete failure.
2. **Match existing patterns.** Before adding new logic, inspect nearby helpers/tests for naming, error handling, generated artifacts, persistence semantics, and cleanup behavior. Prefer extending the local pattern over introducing a parallel one.
3. **Pre-answer reviewer questions.** Ask what Greptile, CodeRabbit, security bots, and maintainers are likely to flag: stale generated files, missing negative tests, fallback paths, cleanup paths, spoofable metadata, broad scope, dead code, or unvalidated external contracts. Fix those before opening or updating the PR.
4. **Test the bug, the non-bug, and the edge seam.** Add a regression for the reported failure, keep an existing happy-path assertion green, and cover one boundary/negative case when the fix changes branching, fallback, auth, config, or persistence.
5. **Self-review the diff before commit.** Run `git diff --check`, read the final diff as a reviewer, and remove accidental refactors, dead branches, debug output, over-broad comments, and unrelated formatting.
6. **Close the loop after push.** Re-read CI and bot comments on the current head. If feedback is actionable, fix it. If feedback is stale, verify the current head and retrigger the least-invasive way. If the same intervention repeats, update the adapter.

## Validation detail

- For environment-sensitive fixes, add at least one realistic workflow check, not just narrow unit coverage.
- For external CLI integration bugs, verify the real subcommand contract before trusting a mock. Check the actual tool help/schema or compare against a known-good in-repo call site. If the test double only records argv and exits `0`, treat that as arg-construction coverage, not proof that the real CLI accepts the invocation.
- For docs or generated-policy/config PRs, run the narrow docs/format/schema parity checks that match the touched files instead of hand-waving docs as "not relevant".
- For extension/channel/runtime work, prefer the extension-specific lane or focused runtime tests when available instead of generic broad-suite claims.
- Capture the exact commands and the important result shape while you work; merged PRs often quote pass counts, proof output, or guard-boundary behavior directly in the PR body.
- If you could not run a full live E2E/platform repro, say exactly what was tested instead, why it is still meaningful, and what remains untested. Recent merged PRs are explicit about proof limits instead of bluffing.
- Expect recent contributor PRs to be judged on both body quality and CI shape. Commonly relevant checks include `Real behavior proof`, `check-guards`, `check-lint`, `check-test-types`, `check-prod-types`, targeted docs or extension lanes, and Critical Quality / security shards. Validate locally with the narrowest commands that de-risk those lanes for your touched area.

## PR body detail

- In `Summary`, explain the user-visible bug, the narrow fix, and the important non-goals. Reviewers appear to prefer "what changed" and "what did not change" over broad architecture narration.
- In `Testing` / `Validation`, list the exact commands run and the meaningful result, not generic claims like "tests passed".
- In `Risk`, name the compatibility/security/runtime risk plainly and explain why the fix is still narrow enough to accept.
- If there is an unrelated or pre-existing failing check, say so explicitly and identify it precisely. Recent merged PRs are honest about unchanged red lanes instead of pretending the branch is fully green.

## Open-PR repair detail

- If the repo is using bot reviews, also inspect the PR review feed for AI review connectors and `greptile-apps`, because their actionable feedback may appear as review comments instead of plain issue comments.
- Look for informational bot comments that may just be FYI, not action items; approval or fork-workflow pending state; overlapping open PRs touching the same files or subsystem; and external CLI call sites that need a real contract check, not just argv tests.
- If a low Greptile score is stale because the current branch head already contains the requested fix, verify the code and focused tests first, then retrigger Greptile with the least-invasive safe action (for example an empty retrigger commit if direct retrigger is unavailable). Leave a short PR comment explaining that the current head already contains the fix and the retrigger is for review refresh.
- Treat security-review bot comments, including top-level issue comments from tools like Aisle, as first-class review input too. If the finding is about spoofable client metadata, prefer gating sensitive behavior on server-granted authorization state (for example scopes) rather than self-declared client name/mode alone.
- When a reviewer or bot questions proof sufficiency, prefer a **production-path local repro** over adding more mock-only tests. Recent merged PRs frequently use isolated temp config/state, real gateway startup, real WebSocket clients, real subprocess invocations, or local platform/runtime behavior probes to close that gap.
- Do not treat GitHub `BLOCKED` state as proof the branch is stale. Verify locally whether the branch already contains current `main`.
- If the PR branch is badly stale but current `upstream/main` already contains the intended fix in the current code layout, prefer refreshing the existing branch to `upstream/main` and leaving a short clarifying PR comment instead of replaying obsolete commits onto moved code.
- For a one-line or otherwise tiny PR that is stale but still needed, explicitly re-check the exact line or behavior on current `main` and the PR head before commenting. Do not rely only on old CI or old bot summaries.
- If CI is partly red for reasons outside your diff, keep the branch honest and specific: name the exact unrelated lane, keep focused local validation in the PR body/comment, and avoid claiming "all checks pass" unless they actually do. Recent merged PRs are often explicit about unchanged failing or unavailable lanes.
- When working across multiple worktrees, do not rely on repo-global `git stash` as a scratchpad. Prefer untracked helper files or same-worktree temp moves instead.
- Do not dump unrelated local environment failures, auth quirks, worktree setup issues, or other local-only noise into routine PR comments.

**Comment examples:**
- *Rebased on main. Addressed review comments (renamed helper, fixed edge case). Tests pass. Should be good to go!*
- *Fixed the merge conflict, rebased on latest main. All green locally. Ready for another look!*
