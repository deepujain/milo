# Apache Airflow sweep and replenish (scheduled)

This is a `Starfighter train` full-cycle prompt. Use the [shared command contract](../../references/commands.md) for scope and legacy aliases; plain `sweep` is Repair only.

Run a complete Starfighter sweep and replenish for **apache/airflow**.
Each scheduled tick is one full e2e pass — rebase, maintain, learn, and replenish.

Read:
- `starfighter/starfighter/SKILL.md`
- `playbooks/contribution-queue.md`
- `references/contribution-quality.md`
- `projects/apache/airflow/SKILL.md`
- `projects/apache/airflow/references/queue-policy.md`
- `projects/apache/airflow/references/learning-log.md`

Local checkout: `{{you.checkouts}}/worktrees/apache/airflow` (remotes: `apache`=upstream,
`origin`=fork). Clone or refresh if missing.

Maintain **5 healthy open contributions** for contributor `{{you.github}}` on
[apache/airflow](https://github.com/apache/airflow). Respect maintainer bandwidth
rules in the project skill — fix existing PRs before opening new ones.

Reconcile departed PRs, maintain every authored open PR, run the bounded learning
scan, then advance every eligible missing slot with screened, non-overlapping
issues up to the live contributor maximum. Do not add a time-based publication
throttle. Update
`projects/apache/airflow/references/queue-policy.md` only when policy changes;
append dated queue state to `docs/sweep-history/apache-airflow.md`. Do
not create files under workspace-root `.starfighter/`.

**Non-interactive maintenance (required):**
- Rebase stale PR bases onto `apache/main`; push to `origin` with
  `--force-with-lease`.
- Run focused `ruff` and targeted `uv run --project … pytest` when fixing failures.
- Include Gen-AI disclosure in PR bodies when applicable.
- Append summaries via `scripts/sweep-log.sh`.

Complete all three phases. Publish every independently validated,
non-overlapping missing slot until the target or live maximum is reached.
Report source-backed blockers, completed actions, and exact queue count. Do not
stop at a status-only report while safe local work remains.

Task plan: `.starfighter/tasks/airflow-sweep-and-replenish.md`
