# Run:ai contribution queue policy

Target healthy open contributions: Paused at bootstrap on 2026-12-19.
Repository or contributor maximum: Unknown.
Configured by: The [Run:ai registry row](../../../references/project-contribution-limits.md) owns the current mode and target.
Refresh trigger: Before any authorized queue run and immediately before publication.

An `untracked` row with `Dashboard visible` permits read-only status and grants
no contribution slots. Never apply the [shared default](../../../references/contribution-queues.md)
while paused. If enabled later, refresh upstream policy and any limit file,
count open PRs by the contributor account including drafts and use the lower
of the configured target and any verified upstream cap. The one-issue rule
applies per PR and sets no per-author limit.
