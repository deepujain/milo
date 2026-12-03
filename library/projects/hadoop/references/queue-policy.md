# Hadoop contribution queue policy

Target healthy open contributions: 5
Repository or contributor maximum: no lower public numeric cap found at the 2026-09-20 snapshot (Hadoop merges through committers; no documented per-author limit)
Configured by: Starfighter default target plus live apache/hadoop policy scan
Refresh trigger: before every replenishment run and whenever repository policy changes
Default publication gate: fill independently validated, non-overlapping slots up to the lower of the configured target and live contributor maximum; no time-based throttle

Live queue at setup (2026-09-20): 9 open authored PRs, all non-draft against
`trunk` (#8670, #8389, #8388, #8335, #8334, #8310, #8307, #8306, #8305).
That is over the target and hard cap of 5, so replenish adds nothing until the
queue drops below the cap. Repair still maintains every open PR.

Read the shared `references/contribution-queues.md` policy before acting.

Maintain owned open PRs first. Count only open, reviewable PRs with no unanswered
feedback, avoidable failing checks, merge conflict, or stale branch. For each new
candidate, inspect the JIRA discussion and linked development, then search open
and merged PRs by JIRA key, distinctive title text, error text, and affected
paths. Old JIRAs whose requested work is already fixed, superseded, or under
active committer review do not qualify.

Stop below target when remaining work is duplicated, already fixed, unreproducible,
blocked on API design, too broad for a reviewable contribution, or unsupported by
a focused unit test. Record the exact blocker and source link rather than creating
quota-driven work. Continue public publication for each qualified slot until the
target or live contributor maximum is reached.
