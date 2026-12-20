# Model Streamer contribution queue policy

Target healthy open contributions: untracked at bootstrap
Repository or contributor maximum: unknown
Configured by: dashboard-only bootstrap on 2026-12-19
Refresh trigger: before an authorized queue run or publication and whenever upstream rules change

Use the current [registry](../../../references/project-contribution-limits.md)
for `dsx-ai-factory/model-streamer`. While the row is `untracked` with
`Dashboard visible`, read-only status is available and contributions are
paused. There is no active numeric target or schedule.

The inspected [contribution guide](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/CONTRIBUTING.md) and
[repository instructions](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/AGENTS.md) list no per-author maximum.
Refresh both, any new limit files and the [branch rules](https://api.github.com/repos/dsx-ai-factory/model-streamer/rules/branches/master)
before acting. If contributions are enabled, apply the [shared queue policy](../../../references/contribution-queues.md)
and the lower of the configured target and any live upstream maximum.
Recount all open PRs by the contributor account, including drafts, immediately
before any authorized publication. Screen for claims and related work using
the [project skill](../SKILL.md).
