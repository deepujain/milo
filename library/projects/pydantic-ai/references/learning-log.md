# Pydantic AI learning log

## 2026-12-16

[PR #14067](https://github.com/pydantic/pydantic-ai/pull/14067)

- **Verified repair.** The sandbox blocked the full install, but the focused
  regression ran without the type checkers. Replace `make install` with a
  frozen sync under `.ws-tmp/` and log long runs in the background.
- **Project policy.** The assignment-only count excluded the adapter's draft
  route. Replace the stale Launch permission with the current registry mode
  and count qualifying drafts against the cap. PR Guard closed the PR after
  draft exit while its issue was unassigned. Verify assignment before promotion.
