# NeMo Relay learning log

## 2026-10-27: bootstrap evidence

- **Count drafts in the non-development-team cap before publication.**
  [PR #1515's closure comment](https://github.com/NVIDIA/NeMo-Relay/pull/1515#issuecomment-6404316304)
  explicitly says the submitter had too many open PRs;
  [merged #1539](https://github.com/NVIDIA/NeMo-Relay/pull/1539) documents the current
  three-open-PR limit and pre-PR discussion/design gates. This supports the queue
  rule, not an inference about contributor quality or team membership.
- **Check the actual source and base before reviving work.**
  [PR #1426's author comment](https://github.com/NVIDIA/NeMo-Relay/pull/1426#issuecomment-6302451470)
  says it was opened from the wrong branch. Closed #1532-1534 lack a stated reason
  in the inspected bodies/comments/reviews; do not classify them as rejected designs.
- **Resolve lifecycle ownership at its source.**
  [PR #1547's review](https://github.com/NVIDIA/NeMo-Relay/pull/1547) asks for the
  owning Agent scope as primary turn identity, with session metadata as fallback.
  [Merged #1546](https://github.com/NVIDIA/NeMo-Relay/pull/1546) keeps Go scopes on
  their owning OS thread and adds scheduler-boundary tests. Future scope changes
  need proof across the lifecycle/async/thread boundary they affect.

These are bounded public observations. This bootstrap ran no upstream regression
suite and started no contribution. Refresh when policy or relevant ownership changes.
