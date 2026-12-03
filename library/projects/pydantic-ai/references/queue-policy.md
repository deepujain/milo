# Pydantic AI contribution queue policy

Target healthy open contributions: 5 (Starfighter default from
references/contribution-queues.md). Contributions active by user decision
2026-11-19; Repair, Launch and Train are authorized.
Repository or contributor maximum: unknown; no numeric per-author cap found in
`CONTRIBUTING.md`, `AGENTS.md`, the PR template or the PR workflows (2026-11-19)
Configured by: Starfighter default; the registry row is the current decision.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever upstream policy changes

Effective cap: the number of open issues a maintainer has assigned to
`{{you.github}}`, plus docs-only or trivial fixes that `CONTRIBUTING.md` exempts
from the issue rule. `pr-guard.yml` closes a non-maintainer PR whose linked
issue is not assigned to its author, so a slot cannot be filled from an
unassigned issue even when the numeric target allows it. Use the lower of the
target, the live cap and this assignment-bound count.

Before each contribution
recount `{{you.name}}`'s (`{{you.github}}`) authored open PRs, including drafts,
and follow the shared [queue policy](../../../references/contribution-queues.md).
No merge or auto-merge authority is implied.
