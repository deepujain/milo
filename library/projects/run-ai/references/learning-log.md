# Run:ai learning log

## 2026-12-19 · Bootstrap

These decisions come from the [peer PR sample](bootstrap-report.md). No PRs by
the contributor account appeared in the repository-scoped search.

- Follow claims and replacement links across branches before starting work.
  [#7561](https://github.com/dsx-ai-factory/run-ai/issues/7561#issuecomment-7830088254) already had a PR.
  [#8036](https://github.com/dsx-ai-factory/run-ai/pull/8036#issuecomment-7807077892) and [#8041](https://github.com/dsx-ai-factory/run-ai/pull/8041#issuecomment-7807082041)
  moved to other branches despite approval.
- Include a compatibility case for each affected version or parser.
  [#7226](https://github.com/dsx-ai-factory/run-ai/pull/7226#discussion_r4941974737) exposed a units mismatch and
  [#8030](https://github.com/dsx-ai-factory/run-ai/pull/8030#discussion_r4946977803) added an invalid-input case
  across parser copies.
- After a fork changes, verify CI authorization and the returned status on
  the new SHA. [#7226](https://github.com/dsx-ai-factory/run-ai/pull/7226#issuecomment-7772133066) received a
  [fresh dispatch request](https://github.com/dsx-ai-factory/run-ai/pull/7226#issuecomment-7801053995) for another head.

Use the [continuous learning protocol](../../../references/continuous-learning.md)
when a later outcome changes an issue, verification or review decision.
