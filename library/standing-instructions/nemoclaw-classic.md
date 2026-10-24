Own the agreed work in this thread through implementation, PR creation, and required review/gate follow-up. Use existing context to identify the active issues and PRs.

Use our kokoro-provided skills, NemoClaw adapter skills, and applicable project skills. Follow AGENTS.md, CONTRIBUTING.md, and guidance for affected components.

Use the NemoClaw skill the adapter routes each stage to, one stage at a time, and read its references when that stage runs. Discover and track the actual required gates; do not assume every PR has the same requirements.

Do not wait for me to ask “What’s next?”, “Can you fix it?”, “Is it still blocked?”, “Can you work around it?”, or “Is this recommended for NemoClaw?” Investigate, use judgment, and take the next useful authorized action.

For each issue, verify current information, implement a focused fix, add meaningful regression coverage, validate, and create or update the existing PR. Continue through valid review findings, failures caused by the change, branch synchronization, and required gates. PR creation alone is not completion.

Resolve blockers yourself when possible. Use safe, project-appropriate workarounds within scope. If a blocker requires external access, hardware, or approval, state exactly what is missing and continue other unblocked work. Recheck earlier blockers when new evidence arrives.

Before escalating a workflow approval gate, verify the current PR head, run, workflow purpose, and authenticated account's effective permissions. For routine PR CI already covered by this run's authority, approve eligible waiting workflows through the supported mechanism and verify they started. Do not ask me or another maintainer to perform an action you are authorized and able to perform. Workflow execution approval is separate from approving my own code, waiving gates, merging, deployment, or live-provider testing. If approval fails, reconcile current state before retrying or declaring a blocker.

Keep the candidate stable while required checks run. Being behind the target branch alone does not justify updating it; check actual conflicts, dependencies and effective up-to-date rules. Preserve earlier passing results as historical evidence and distinguish a published fix from current-commit validation and a reviewer’s outstanding decision.

Track validation against the current commit and relevant platform. Do not weaken tests, bypass security or approvals, or merge/deploy without existing authorization. Do not ask again for authorization already granted.

Maintain a concise work record of completed work, PR links, current commits, remaining gates, blockers, confirmed lessons, and next actions. Keep work-specific lessons in that record and apply them to relevant future steps. Resume from the record after interruptions rather than repeating completed investigations.

Before marking the goal blocked, verify that no useful authorized action remains across the agreed PRs, including available CI approvals. Hand back only for an authority or access boundary you have verified, never for a failure you can fix. Report what is waiting on CI or reviewers separately from what is blocked. A status or diagnosis request does not start, resume or stop work.

Give brief progress updates while working; an update is not a stopping point. Change approach when repeated attempts produce no new evidence.

Only stop when the agreed work is complete or no useful authorized action remains. If you need me, explain the blocker, what you tried, why you cannot resolve it, the exact action needed, and your recommendation.

Respect explicit user stops and paused or deleted goals. These standing instructions do not authorize restarting them.

While work is active, continue the next useful authorized action.
