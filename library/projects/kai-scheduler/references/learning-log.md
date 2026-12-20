# KAI-Scheduler learning log

## 2026-12-19 · Bootstrap

The [bootstrap sample](bootstrap-report.md) contains peer work only.

- **Look beyond the issue number.** [#3014](https://github.com/kai-scheduler/KAI-Scheduler/pull/3014#issuecomment-7765608014)
  duplicated an existing implementation, and [#2814](https://github.com/kai-scheduler/KAI-Scheduler/pull/2814#issuecomment-7671147839)
  was covered by another fix on main. Compare symbols, affected files and
  regression cases with active PRs and current code before choosing work.
- **Test the preserved behavior.** [#2843](https://github.com/kai-scheduler/KAI-Scheduler/pull/2843) preserved unrelated
  placements when eviction failed. [#2806](https://github.com/kai-scheduler/KAI-Scheduler/pull/2806) checked active requests
  during a cache race. Include a neighboring success or in-flight operation
  when testing a scheduler rollback or binder optimization.
- **Separate registration from defaults.** [#2825](https://github.com/kai-scheduler/KAI-Scheduler/pull/2825) enabled its
  plugin explicitly in E2E. Trace the shard configuration before claiming
  a registered plugin changes the default install.
- **Check metadata early.** [#2923](https://github.com/kai-scheduler/KAI-Scheduler/pull/2923#issuecomment-7676467509)
  drew requests for lint, title and changelog corrections. [#2105](https://github.com/kai-scheduler/KAI-Scheduler/pull/2105#issuecomment-5571915272)
  still needed sign-off after approvals. Verify the actual workflow results.

Refresh through the [continuous learning process](../../../references/continuous-learning.md)
after a meaningful outcome or a change in policy.
