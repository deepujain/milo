# LiteLLM contribution queue policy

Target healthy open contributions: 5 (Starfighter default from
references/contribution-queues.md). Contributions active by user decision
2026-11-19; Repair, Launch and Train are authorized.
Repository or contributor maximum: unknown; no numeric per-author cap found in
`CONTRIBUTING.md`, `AGENTS.md`, the PR template or the PR workflows (2026-11-20).
Contributors in the PR history describe a self-imposed open-PR slot limit; it is
not an upstream rule.
Configured by: Starfighter default; the registry row is the current decision.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever `CONTRIBUTING.md`, `AGENTS.md` or the PR template changes,
or a maintainer states a cap

Effective cap while contributions are enabled: the lower of the target, any live
cap, and the number of candidate issues that pass the adapter's gates (signed CLA,
fork in place, no maintainer or other PR already fixing the issue, live proof
possible with credentials the user supplied). A first-time contributor's CI waits
for maintainer approval, so expect slots to stay unhealthy until a maintainer
acts; record that as an external blocker per PR and keep screening independent
slots.

Before each
contribution recount `{{you.name}}`'s (`{{you.github}}`) authored open PRs,
including drafts, and follow the shared
[queue policy](../../../references/contribution-queues.md). No merge or
auto-merge authority is implied.
