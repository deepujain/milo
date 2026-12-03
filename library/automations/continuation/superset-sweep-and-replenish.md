# Apache Superset sweep and replenish (scheduled)

This is a `Starfighter train` full-cycle prompt. Use the [shared command contract](../../references/commands.md) for scope and legacy aliases; plain `sweep` is Repair only.

Run a complete Starfighter sweep and replenish for **apache/superset**.
Each scheduled tick is one full e2e pass — rebase, maintain, learn, and replenish.

Read:
- `starfighter/starfighter/SKILL.md`
- `playbooks/contribution-queue.md`
- `references/contribution-quality.md`
- `projects/apache/superset/SKILL.md`
- `projects/apache/superset/references/queue-policy.md`

Local checkout: `{{you.checkouts}}/worktrees/apache/superset` (remotes: `apache`=upstream,
`origin`=fork). Clone or refresh if missing.

Maintain **5 healthy open contributions** for contributor `{{you.github}}` on
[apache/superset](https://github.com/apache/superset).

Reconcile departed PRs, maintain every authored open PR, run the bounded learning
scan, then advance every eligible missing slot with screened, non-overlapping
issues up to the live contributor maximum. Do not add a time-based publication
throttle. Update
`projects/apache/superset/references/queue-policy.md` only when policy changes;
append dated queue state to `docs/sweep-history/apache-superset.md`.

**Non-interactive maintenance (required):**
- Rebase stale PR bases onto `apache/master`; push to `origin` with
  `--force-with-lease`.
- Run `pre-commit run` on changed files before push; targeted pytest or Jest
  when fixing failures.
- Append summaries via `scripts/sweep-log.sh superset`.

Complete all three phases. Publish every independently validated,
non-overlapping missing slot until the target or live maximum is reached.
Report source-backed blockers, completed actions, and exact queue count. Do not
stop at a status-only report while safe local work remains.

Task plan: `.starfighter/tasks/superset-sweep-and-replenish.md`
