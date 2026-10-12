# ts-mono contribution queue policy

Status: cold vault, repair only (user decision, 2026-09-25).
New-contribution target: 0; former target 10 is inactive.
Apply the [shared cold-vault contract](../../../references/commands.md#cold-vault-repair-only).
Repair existing active PRs only, then stop. No Launch, Train, new issue discovery,
parked-candidate publication, or replacement PRs until explicitly re-enabled.

The historical screening notes below are inactive while vaulted.

Live delivery identity: authenticated contributor `{{you.github}}`; upstream access
is read-only and publications use the `{{you.github}}/ts-mono` fork.

An active CI run makes only that PR temporarily unhealthy; it does not block
independent, qualified contributions from filling other concurrent slots.

The complete 2026-09-09 issue and PR screen produced a source-backed ceiling
of three healthy authored contributions after #628 opened. The remaining open
issues are assigned, already covered by open PRs, already fixed on `main`,
awaiting maintainer product direction, reported fixed but still open, or broad
enough to require prior direction. Re-screen rather than treating that ceiling
as permanent.

Read the shared references/contribution-queues.md policy before configuring
or acting on a target.
