# NeMo Speech contribution queue policy

Target healthy open contributions: 5 (Starfighter default from
references/contribution-queues.md). Contributions active by user decision
2026-11-19; Repair, Launch and Train are authorized, including the fork and
first push.
Repository or contributor maximum: unknown; no numeric per-author cap found in
`CONTRIBUTING.md`, `AGENTS.md`, the PR template or `.github/pr-limits.json`
(404) on 2026-11-19
Configured by: Starfighter default; the registry row is the current decision.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever upstream policy changes

Effective cap if contributions are enabled: the lower of the target, any live
cap, and the number of qualified, non-duplicate bug fixes. Outside PRs wait a
median of about 48 days for merge in the 2026-11 sample (7 to 79 days) and each
push needs a maintainer `/ok to test <sha>`, so slots fill slowly. A user who
opens many small PRs risks duplicates; screen every candidate against open
PRs first.

Before each contribution recount `{{you.name}}`'s (`{{you.github}}`) authored open
PRs, including drafts, in `NVIDIA-NeMo/Speech`, and follow the shared
[queue policy](../../../references/contribution-queues.md). No merge or
auto-merge authority is implied.
