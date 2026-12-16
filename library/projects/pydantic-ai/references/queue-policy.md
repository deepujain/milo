# Pydantic AI contribution queue policy

Target healthy open contributions: 5 (Warp Speed default).
Repository or contributor maximum: unknown; no numeric per-author cap found in
`CONTRIBUTING.md`, `AGENTS.md`, the PR template or the PR workflows (2026-11-19)
Configured by: the [project registry](../../../references/project-contribution-limits.md)
for both mode and target.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever upstream policy changes

When new contributions are authorized, use the lowest of the target, the
live cap and the number of eligible contributions. Count open issues a
maintainer assigned to you and docs-only or trivial fixes exempt under
`CONTRIBUTING.md`. Include unassigned issues only if they qualify for the
[draft route in SKILL.md](../SKILL.md#contribution-gate-agree-first-then-code).
Keep each such PR in draft until its issue is assigned to the PR author.

Before each contribution
recount `{{you.name}}`'s (`{{you.github}}`) authored open PRs, including drafts,
and follow the shared [queue policy](../../../references/contribution-queues.md).
No merge or auto-merge authority is implied.
