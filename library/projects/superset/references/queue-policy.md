# Superset queue policy

Queue target: **5 authored open PRs** (Starfighter default for this project).
There is no user-confirmed override; the SkillSpector target-10 override is
project-specific and does not apply here.

## Rules

- Replenish maintains the queue at the target: when an authored PR departs
  (merge/close), the next run opens qualified independent slots up to the cap.
- An in-flight run cannot be stopped: treat a stale run's result as stale and
  let the current run apply corrections.
- Merges are performed by ASF committers; approval and green checks are
  head-specific.
- Upstream base movement alone is not a change and does not require a rebase.
- A replenish slot stays blocked when qualified candidates are exhausted;
  re-screen on new issues and re-check covering-PR staleness each run.

Past sweep state lives in [sweep history](../../../docs/sweep-history/superset.md). It is a record, not policy: read it only when a decision needs a specific earlier observation. Write new sweep state there, not here.
