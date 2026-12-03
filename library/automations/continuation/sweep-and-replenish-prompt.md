# PR Train Continuation Prompt

For `Starfighter train all`, first enumerate every configured queue project, then
launch one independent **local subagent per project in the same parallel tool
call**. Do not run `sweep-all-projects.sh` or any serial all-project Maintain
pass first. Give each project agent its checkout/worktree boundary and require
it to execute this entire prompt from Maintain through Replenish.

Each project agent must use the Starfighter skill, selected engineering principles
and decision rules, contribution-queue and PR-maintenance playbooks,
continuous-learning guidance, delegation boundaries, project adapter, task
artifact, helper programs, and verification gate. It owns every authored open
PR in that repository, including rebases, conflicts, human/bot review comments,
code and tests, project validation, CI failure diagnosis, fork delivery,
review replies/reactions, exact-head rechecks, self-learning improvements, and
queue replenishment.

The main agent only coordinates and integrates: review every structured project
receipt, resume or replace stopped/incomplete project agents, verify live
delivery claims, and append one combined summary after all projects finish.

The coordinator creates one `<run-id>` and runs
`scripts/sweep-runtime.sh prepare <run-id> <project-slug>` for each project
before delegation. The project owner's first action is:

```bash
eval "$(scripts/sweep-runtime.sh init <run-id> <project-slug>)"
```

Checkpoint each phase with `sweep-runtime.sh checkpoint`, then call `finish`.
Use the emitted isolated temporary directory and project log. Never append the
global log from a project owner. Apply permission, sandbox, and cleanup behavior
from `integrations/<platform>/runtime-contract.md`; if cleanup is unavailable,
checkpoint `cleanup_deferred`, retain the ignored artifact, and finish.

Do not wait more than five minutes for external CI or review. Retry a
no-progress operation only once after changing the input or method. Hand off a
partial receipt and resume token at 90 minutes instead of continuing
invisibly. The coordinator replaces an owner once when no startup checkpoint
appears within three minutes.

After the startup window and before integration, the coordinator runs:

```bash
scripts/sweep-watchdog.py <run-id> --root .starfighter/runs
```

Act on `REPLACE` or `HANDOFF`; do not wait on either state.

Run a complete Starfighter `train` for **<project slug>** in
**<local checkout path>**. Read the project skill, its queue policy, and the
shared contribution queue policy. Maintain the configured target of
**<X> healthy open contributions** without exceeding the verified project or
contributor maximum.

Each tick runs **PR Repair → Learn → Replenish** (all three mandatory):

1. **PR Repair** — reconcile departed PRs; build the readiness matrix, then
   repair every authored open PR (rebase,
   **resolve conflicts**, recover from push-stale, fix CI, actionable human/bot
   reviews); sweep action table per project skill. If `sweep-maintain.sh` logs
   `CONFLICT`, `PUSH FAILED`, or `FAILED`, fix per
   `playbooks/contribution-queue.md` maintain failure recovery — verify on GitHub,
   then continue (do not stop the tick).
2. **Learn** — bounded scan of review comments, CI failures, bot tools, and
   departed/peer PRs (merged and not merged); update project skill or learning log
   when evidence-backed.
3. **Replenish** — advance every eligible missing slot through the full
   contribution recipe and publish independently validated work until the lower
   of the configured target and live contributor maximum is reached. Immediately
   before each publication, refresh the live authored open queue and project
   limit. Record a source-backed blocker for every unavailable slot.

The canonical full-cycle command is `Starfighter train`; `Starfighter launch` repairs and
fills slots while capturing encountered lessons. Resolve legacy aliases through
`references/commands.md`. Plain `sweep` means Repair only and does not invoke
this full-cycle prompt. Launch becomes a verified no-op when the queue is at cap.
This prompt describes one run; only an explicit scheduling request creates
recurring work. No command grants merge authority.

The final user-facing response must follow
the current `references/sweep-output-contract.md`; reload it on every run rather
than relying on a cached or project-local matrix format. Draft the canonical Markdown receipt to
a temporary file, validate it with
`python3 scripts/verify_sweep_output.py <report-file>`, and retain it unchanged.
Return the complete icon-prefixed readiness matrix by default, including all
project checks and the RFR/RFM/Overall/Next Action tail. Never abbreviate it
even when all PRs share a blocker. Only when the user explicitly requests an
image, normalize the validated receipt as defined in
`references/sweep-image-card.md` and render it with
`python3 <starfighter-root>/scripts/render_sweep_card.py <data.json> <card.svg>`,
resolving `<starfighter-root>` from the loaded Starfighter skill location. Project
adapters supply values only and must not override the shared renderer's style.
Never substitute built-in image generation, a
project-specific template, the operational sweep-log summary, free-form prose,
PR bullets, or an artifact list for the canonical receipt.

For a single-project tick, append its summary table to
`.starfighter/sweep-output.log`:

```bash
scripts/sweep-log-summary.sh <reason> <project> \
  --maintain "..." --action "..." --lesson "..."
```

For a project subagent inside `Starfighter train all`, return the same fields as a
structured receipt and do not append the global table. The main agent combines
all project receipts into one table.

The final table uses `Self Learning`. Give Action and Self Learning one or two
concrete lines each. Action must summarize code, CI, review, rebase, and
replenishment work actually completed. Self Learning must state the durable
lesson and exact skill/log update, or `No skill update:` with an evidence-based
reason. Never use `see tick`, `see SWEEP line`, `see queue-policy`, or another
pointer in place of the summary.

Do not create overlapping or unvalidated work simply to reach the target. Do
not invent a time-based publication throttle or wait for an earlier PR's CI or
review before publishing another independent qualified slot. Report completed
actions, source-backed blockers, evidence, and the exact queue count. Do not
stop after Maintain alone or at a status-only report.
