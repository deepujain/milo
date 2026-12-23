# Agent routing and recovery

## Provider choice

Open **Settings → AI agent → Agent routing → Configure**. Sign in to the
providers you want to use, select backups and save. Each approved provider
can receive the task and access its checkout. Provider usage may incur charges.

| Mode | How Milo chooses |
| --- | --- |
| Off (default) | Use the configured provider. |
| On quota exhaustion | Keep the preferred provider while its allowance permits the work. Try eligible backups in order if the allowance runs out. |
| Balanced | Compare eligible stage models by busy workers and recent results. Break ties using median estimated cost when every candidate has at least three priced runs. |

Routing supports local Codex, Claude Code and Grok Build. It covers Shepherd,
triage, issue research, builds, repairs, reviews and testing. Explicit provider
overrides, cloud sessions and remote compute stay on their assigned provider.
Manual priority controls and project pauses still apply.

Balanced routing looks at up to 20 comparable runs per stage and model.
It credits verified **Ready for review** and **Maintainer Approval Required**
outcomes. A finished agent process alone earns no credit. Mixed-provider
runs are excluded. A compatible saved conversation takes preference.

## What continues

If a provider reports exhausted quota during a routed turn, Milo keeps the
same run, tries each provider at most once and puts the exhausted provider
on a 30-minute cooldown. Existing account holds may last longer. The next
agent starts a fresh conversation on the same machine. Select the PR in
**Mission Control → Live activity** to inspect the choice and handoffs.

Checkpoints for supervised work record the last stage, observed PR head,
verified worktree, change count and recent check outcomes. Recovery guidance
depends on what stopped the work. For example, a timeout suggests a narrower
regression. A changed PR head calls for refreshing GitHub and retesting the
affected paths. Prior results are context only. Required checks still apply.
The handoff note excludes raw diffs, command lines and provider conversations.

## Standby machine

1. Run updated Milo instances with distinct place names and access to the
   same private GitHub assignment gist. Onboard the project on both.
2. In **Projects → Runs on**, choose the primary and a different **Standby**.
   Confirm the assignment. Leave Standby unassigned to prevent takeover.
3. Keep Shepherd and repairs enabled on both machines. The primary must
   confirm the assignment in two successive check-ins before takeover is armed.

Machines check in every five minutes. A protected worker stops if it loses
ownership, cannot confirm its assignment or its 30-minute lease expires.
After 35 minutes without a primary heartbeat, the standby can take ownership
at its next check-in if the project is eligible and it has capacity.
The returning primary watches the project. Reassign it manually to move it back.

**Monitor Only is local.** It stops publishing heartbeats. Clear Standby
before intentionally taking an armed primary offline if you want work to stop
everywhere. Standby recovery uses GitHub state. Unpushed commits, uncommitted
files and local checkpoints stay on the original machine. Check that checkout
before discarding it. Gist updates are checked after writing, but GitHub
does not provide an atomic lock across these machines.
