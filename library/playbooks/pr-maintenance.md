# PR Maintenance Playbook

Apply [PR lifecycle and evidence](../references/pr-lifecycle.md) before repair.
The project adapter supplies the two gate definitions and tool applicability;
draft exit, human-review readiness, approval, and merge are distinct outcomes.

1. Read the live PR before changing code: review threads, latest replies,
   merge state, required checks, check suites, and linked issue state. When a
   repository publishes review evaluation through `workflow_run`, inspect that
   evaluation separately from the PR check rollup, bind it to the current head
   SHA, and read its finding artifacts. A green check rollup is not proof that
   the separate evaluation passed or even ran.
2. Classify each signal as actionable code, contributor-actionable workflow,
   maintainer-only gate, or informational history.
   A draft is active maintenance, not a passive status. Identify the exact
   readiness delta for every draft, complete every contributor-owned CI,
   review, branch, validation, and publication action. Leave draft only when
   the project's draft-exit gate passes, then collect newly triggered checks
   before claiming human-review readiness. Wait for pending evaluation; repair
   failures or use a policy-authorized bounded rerun. A maintainer decision
   can be required before any rerun. Report the gate and owner when blocked.
3. **Address actionable review comments on the current head.** Human and bot
   threads count equally when the finding is valid on the latest commit:
   fix surgically, add a regression test when the reviewer asks or the bug is
   non-obvious, validate, rebase when required, and preserve remote maintainer
   commits. Valid blocking findings from a separate review evaluator follow the
   same rule and require a fresh exact-head evaluation after repair.
4. **Reply on each addressed thread** before moving on: one concise comment on
   the exact thread stating what changed (file, behavior, or test). Do not post
   a single top-level summary instead of thread replies. After replying, react
   to the review comment (GitHub 👍 / like) when the platform allows it.
   Check the final reply before publishing. No outbound GitHub prose may contain
   an em dash, including titles, bodies, comments, reviews, or replies.
5. Skip or defer only with a concrete reason tied to the current head (outdated
   diff, maintainer-only gate, duplicate of a fix already on head). Never leave
   valid feedback silent.
   **Challenge a wrong bot finding once.** Validate each finding from a review
   bot such as CodeRabbit against the current commit and the existing evidence
   before changing code. Repair the valid defects. For a finding you dispute,
   do not change code to satisfy it: reply once on that exact thread with the
   precise code path, the tests that cover it and authenticated runtime
   evidence, ask the bot to distinguish a demonstrated defect from an optional
   improvement, and acknowledge any coverage gap that remains. Then let the bot
   answer. If it accepts, it resolves the thread and its status follows; do not
   resolve the thread yourself. If it still disagrees, do not argue a second
   time: repair the finding if its new argument shows a defect, otherwise leave
   the thread open and report it for a person to decide. Human reviewers are
   never challenged this way; answer them on the thread and let them decide.
   Challenge only a bot that reads replies on its own review threads, such as
   CodeRabbit. Never post a PR comment to answer a bot that does not read
   replies, such as a review advisor that runs after CI and posts one sticky
   comment: it never sees the reply, which reads as the author talking to
   themselves. Record the disputed finding, its evidence and the remaining gap
   in the run report instead, and leave the PR silent.
   **One push meets every gate.** Every push restarts CI and every review gate,
   so a push that settles one finding and leaves the next costs a full cycle.
   Before each push: update the branch from its base and resolve any conflict;
   collect every open finding on the head (failed CI, unresolved bot and human
   threads, review-gate findings) and settle all of them in that push; run the
   project's local review gates over the full diff, as its adapter names them;
   and run the checks the change affects. If the push itself fails for a reason
   outside the change, such as a killed hook or a dropped connection, leave the
   signed commit clean in its worktree and report outcome `local`, so Starfighter
   pushes it with the hooks instead of spending a round.
6. Verify the remote head, author, and the repository's applicable DCO/signature
   requirements using its publication contract. Do not rebase solely to remove
   a behind count or amend a published commit when history rewriting is forbidden.
7. Re-read the new head. Report pending gates accurately and continue with
   independent queue work.
8. At the handoff boundary, keep the public receipt small and reviewer-usable:
   explain the user problem and owning fix, name the meaningful current-head
   validation, and state any proven external exception without calling the
   failed suite green. Update an existing top-level receipt instead of posting
   another one. The private readiness matrix retains the complete gate detail.
