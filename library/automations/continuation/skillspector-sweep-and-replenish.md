# SkillSpector sweep and replenish (scheduled)

This is a `Starfighter train` full-cycle prompt. Use the [shared command contract](../../references/commands.md) for scope and legacy aliases; plain `sweep` is Repair only.

Run a complete Starfighter sweep and replenish for **skillspector**.
Each scheduled tick is one full e2e pass — rebase, maintain, learn, and replenish.

Read:
- `starfighter/starfighter/SKILL.md`
- `playbooks/contribution-queue.md`
- `references/contribution-quality.md`
- `projects/skillspector/SKILL.md`
- `projects/skillspector/references/queue-policy.md`
- `projects/skillspector/references/learning-log.md`

Local checkout: `{{you.checkouts}}/worktrees/nvidia/skillspector` (clone or refresh if missing).

Maintain **5 healthy open contributions** for contributor `{{you.github}}` on
`NVIDIA/SkillSpector`. Use the GitHub access ladder; prefer `gh` when authenticated.

Reconcile departed PRs, maintain every authored open PR, run the bounded learning
scan, then advance every eligible missing slot up to the live contributor
maximum. Do not add a time-based publication throttle. Update
`projects/skillspector/references/queue-policy.md` only when policy changes;
append dated queue state to `docs/sweep-history/skillspector.md`.
Do not create files under workspace-root `.starfighter/`.

**Non-interactive maintenance (required for scheduled runs):**
- Rebase stale PR bases with `gh pr update-branch --rebase` first; do not open
  local worktrees or force-push unless GitHub rebasing fails.
- Do not modify global git config; rely on existing repo/worktree signing setup.
- Run all status, CI, and maintenance commands without asking for approval.

Complete all three phases. Publish every independently validated,
non-overlapping missing slot until the target or live maximum is reached.
Report source-backed blockers, completed actions, and exact queue count. Do not
stop at a status-only report while safe local work remains.

Task plan: `.starfighter/tasks/skillspector-sweep-and-replenish.md`
