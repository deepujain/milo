> Disabled by user decision 2026-09-28. Do not execute this historical
> continuation: NemoClaw Launch, Repair and tracking are disabled.

# NemoClaw sweep and replenish (scheduled)

This is a `Starfighter train` full-cycle prompt. Use the [shared command contract](../../references/commands.md) for scope and legacy aliases; plain `sweep` is Repair only.

Run a complete Starfighter sweep and replenish for **nemoclaw**.
Each scheduled tick performs PR Repair, Learn, and Replenish using current
upstream policy. Base integration is conditional, not an automatic first step.

Read:
- `starfighter/starfighter/SKILL.md`
- `playbooks/contribution-queue.md`
- `references/contribution-quality.md`
- `projects/nemoclaw/SKILL.md`
- `projects/nemoclaw/references/queue-policy.md`
- `projects/nemoclaw/references/issue-to-human-review.md`

Local checkout: `{{you.checkouts}}/worktrees/nvidia/nemoclaw` (clone or refresh if missing).

Maintain **5 healthy open contributions** for contributor `{{you.github}}` on
`NVIDIA/NemoClaw`. Follow the full NemoClaw PR recipe for maintenance and
replenishment, including the sweep table format in the project skill.

Reconcile departed PRs, maintain every authored open PR, run the bounded learning
scan, then advance every eligible missing slot up to the live contributor
maximum. Do not add a time-based publication throttle. Update
`projects/nemoclaw/references/queue-policy.md` only when policy changes; append
dated queue state to `docs/sweep-history/nemoclaw.md`.
Do not create files under workspace-root `.starfighter/`.

For every open PR, audit PR Review Advisor independently of `gh pr checks`:
discover the latest Advisor comment and Actions run, compare its evaluated SHA
with the live head, inspect `Require no Advisor blockers`, and read specialist
reports and classify findings. Repair valid candidate defects and determine
which E2E recommendations are required. A failed/missing specialist requires a
maintainer decision before rerun or deferral; no automatic empty-commit retrigger.
Require fresh applicable evidence after a candidate change. Keep Draft exit and
human-review readiness separate, including automation triggered by promotion.

Treat every completed failed, skipped, stale, unavailable, or missing readiness
gate as unfinished actionable work. Each tick must repair, launch a bounded
rerun/retrigger, dispatch eligible E2E, or report the exact exhausted blocker
and action owner. Only queued or running work already launched by this task can
justify a quiet unchanged result. Never report "no actionable state changed"
for a completed red or unavailable gate.

**Non-interactive maintenance (required for scheduled runs):**
- Integrate the actual PR base only for a conflict, required merged dependency,
  or final gate, at most once per evaluation cycle. Preserve published ancestry
  and use upstream guarded publication. Do not use GitHub rebase or blanket
  stale-branch updates. The legacy helper's `POLICY_HANDOFF` routes to the stage
  owner; it is not a completed repair.
- Do not modify global git config; use existing NemoClaw signing setup in the
  checkout/worktree.
- Run all status, CI, and maintenance commands without asking for approval.

Complete all three phases. Publish every independently validated,
non-overlapping missing slot until the target or live maximum is reached.
Report source-backed blockers, completed actions, and exact queue count. Do not
stop at a status-only report while safe local work remains.

Task plan: `.starfighter/tasks/nemoclaw-sweep-and-replenish.md`
