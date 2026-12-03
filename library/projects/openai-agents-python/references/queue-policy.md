# OpenAI Agents Python SDK contribution queue policy

Target healthy open contributions: 0 (none authorized). Starfighter default
would be 5 (references/contribution-queues.md), but the project is paused.
Repository or contributor maximum: 0 for non-collaborators. `CONTRIBUTING.md`
limits pull requests to repository collaborators; the contributor account has pull-only
access (checked 2026-11-19). No numeric per-author cap for collaborators found.
Configured by: upstream policy plus Starfighter default. Registry row is
`untracked` with "Dashboard visible", so the project shows with contributions
paused.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever `CONTRIBUTING.md` changes or the user gains write access
(`gh api repos/openai/openai-agents-python --jq .permissions`)

Effective cap: 0 while the user is not a collaborator. A configured target does
not override the upstream rule. Issues are the accepted route for outside
input.

Bootstrap starts no contributions and creates no schedule. It permits local
preparation only: issues, comments, claims, PRs and chat messages are external
writes and need their own authorization. Before each contribution recount
`{{you.name}}`'s (`{{you.github}}`) authored open PRs, including drafts, and
follow the shared [queue policy](../../../references/contribution-queues.md).
No merge or auto-merge authority is implied.
