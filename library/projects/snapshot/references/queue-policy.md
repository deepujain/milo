# Snapshot contribution queue policy

Target healthy open contributions: untracked at bootstrap
Repository or contributor maximum: unknown
Configured by: local bootstrap on 2026-12-19
Refresh trigger: before any authorized queue run or publication and on policy changes

The [project registry](../../../references/project-contribution-limits.md)
controls eligibility for `ai-dynamo/snapshot`. An `untracked` row with
Dashboard visible pauses contributions and sets no active target. Read-only tracking does not authorize repair, publication
or scheduling.

No numeric per-author maximum was found in [CONTRIBUTING.md](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/CONTRIBUTING.md),
[AGENTS.md](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/AGENTS.md) or [governance](https://github.com/ai-dynamo/snapshot/blob/bdabc7cb320bca092249732387627e67d3dd15bc/GOVERNANCE.md).
Treat that maximum as unknown. Before any separately authorized queue run,
read the [shared queue policy](../../../references/contribution-queues.md),
refresh these sources and inspect new limit files. Apply the current mode
and the lower of an authorized numeric target and any live contributor
maximum. Count every open PR by the contributor account, including drafts,
immediately before publication.

Screen open `approved` issues for assignments, claims in comments, overlapping
files, linked work and merged replacements. Follow the [project skill](../SKILL.md)
for design review, identity, testing and the maintainer-controlled mirror.
Never count a local branch as an open contribution.
