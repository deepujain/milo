Give me a short status update and, if needed, a stalled-work diagnosis for the PR assigned to this Pulsar thread. Use existing context to identify the PR and read-only checks to verify current information.

Report:
- The PR link and current head commit.
- Concrete progress since the last update.
- Its current station and substation, using the project’s workflow.
- Remaining checks, review findings, approvals, and merge gates.
- Current blockers, whether earlier blockers have cleared, and anything requiring my action.
- Whether work on this PR is active, waiting, paused, stalled, completed, or unknown.

If work is stalled, explain:
- What happened immediately before it stopped.
- The actual stopping reason and supporting evidence.
- Whether stopping was an agent decision or a system-enforced stop.
- Whether the cause is a code/test problem, environment problem, external dependency, missing authorization, or system/budget limit.
- What you could resolve yourself if I authorize resuming, what requires an external action, and your recommended next step.

Distinguish normal waiting for CI or human review from a stall. Separate the original stopping cause from obstacles discovered afterward. If the cause is unknown, identify the missing evidence rather than guessing.

Use simple words. Tie check and review evidence to the relevant commit, and identify stale, skipped, missing, or unavailable information. If there has been no progress, say so and explain why.

This request is for status and diagnosis only. Do not change execution state: let active work continue under its existing instructions, but do not resume stalled or stopped work, recreate goals, edit files, push commits, or trigger new validation runs because of this request.

Give me the report. Wait for my instruction before taking corrective action on stalled work.
