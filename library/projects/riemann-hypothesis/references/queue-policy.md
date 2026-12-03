# Riemann Hypothesis verification repository contribution queue policy

Target healthy open contributions: 0 (none authorized). Starfighter default
would be 5 (references/contribution-queues.md), but the bootstrap request did
not authorize contributions, so the project is paused.
Repository or contributor maximum: unknown. No `CONTRIBUTING.md`, per-author
limit file or template exists (community profile health 25%, checked
2026-11-21). The repository was created 2026-11-20.
Configured by: bootstrap request plus Starfighter default. Registry row is
`untracked` with "Dashboard visible", so the project shows with contributions
paused.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever a contribution guide, license, branch protection or the
mirror check in `.github/workflows/checks.yml` changes; and when a maintainer
states what outside work they want.

Effective cap: 0 until the user resumes contributions for this project. A
configured target never overrides the immutable-mirror rule in the project
skill: the submitted source under `src/` (except `Challenge.lean`),
`lean-toolchain`, `lake-manifest.json` and the original `lakefile.toml` content
cannot change, so most community PRs here are not mergeable by design.

Bootstrap starts no contributions and creates no schedule. It permits local
preparation only: issues, comments, claims, PRs and chat messages are external
writes and need their own authorization. Before each contribution recount the
contributor account's authored open PRs, including drafts, and follow the
shared [queue policy](../../../references/contribution-queues.md). No merge or
auto-merge authority is implied.
