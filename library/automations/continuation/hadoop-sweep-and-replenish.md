# Apache Hadoop sweep and replenish (scheduled)

This is a `Starfighter train` full-cycle prompt. Use the [shared command contract](../../references/commands.md) for scope and legacy aliases; plain `sweep` is Repair only.

Run a complete Starfighter sweep and replenish for **apache/hadoop**.

When this prompt runs, execute **full Starfighter** — not a status-only report.

Read:
- `starfighter/starfighter/SKILL.md`
- `playbooks/contribution-queue.md`
- `references/contribution-quality.md`
- `projects/apache/hadoop/SKILL.md`
- `projects/apache/hadoop/references/queue-policy.md`

Local checkout: `{{you.checkouts}}/worktrees/apache/hadoop` (remotes: `apache`=upstream,
`origin`=fork).

Maintain authored open PRs for `{{you.github}}` on [apache/hadoop](https://github.com/apache/hadoop).
Default target **5 healthy open** contributions; do not replenish while open count
exceeds target.

Rebase every stale branch onto `apache/trunk`, push to `origin`, address CI/review
action items per project skill §9. Trigger Yetus with empty commit when checks are
stale and branch is current.

**Do not** post bulk @-mention review-request comments on scheduled ticks. That
was a one-time user-directed outreach on 2026-09-01 (Hadoop only); see
`queue-policy.md`.

**Non-interactive maintenance (required):**
- Use local worktree rebase + `git push origin --force-with-lease` (no GPG signing).
- Run focused `./mvnw` tests when fixing failures.
- Log results to `starfighter/.starfighter/sweep-output.log` via `scripts/sweep-log.sh`.

Task plan: `.starfighter/tasks/hadoop-sweep-and-replenish.md`
