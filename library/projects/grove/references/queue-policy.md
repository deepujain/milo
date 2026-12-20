# Grove contribution queue policy

Target healthy open contributions: paused at bootstrap on 2026-12-19

Repository or contributor maximum: unknown

Configured by: [current Warp Speed registry](../../../references/project-contribution-limits.md)

Refresh trigger: before any queue run or publication and after policy changes

The `ai-dynamo/grove` row controls the current mode and target. An
`untracked` row with Dashboard visible allows inspection with contributions
paused. Bootstrap grants no publication or scheduling authority.

For separately authorized work, read the [queue rules](../../../references/contribution-queues.md)
and refresh [CONTRIBUTING.md](https://github.com/ai-dynamo/grove/blob/main/CONTRIBUTING.md),
[workflows](https://github.com/ai-dynamo/grove/tree/main/.github/workflows), any new agent instructions
and any contributor limit. No numeric per-author maximum was found at
bootstrap. Use the lower of the currently authorized target and a verified
live contributor maximum. Count all open PRs by the contributor account,
including drafts, immediately before publication. Recheck issue state,
competing work, sign-offs and trust requirements per the [Grove skill](../SKILL.md).
