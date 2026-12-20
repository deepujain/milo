# Model Streamer learning log

## 2026-12-19 · Bootstrap

The contributor account had no PRs in the authenticated author search.
These lessons come from peer work. Refresh them under the
[continuous learning protocol](../../../references/continuous-learning.md).

- **Check claims and the actual diff.** [Issue #465](https://github.com/dsx-ai-factory/model-streamer/issues/465#issuecomment-7849296405)
  had no assignee but a contributor had claimed it. [#530](https://github.com/dsx-ai-factory/model-streamer/pull/530)
  documents real metadata and explicitly leaves the mock separate.
  [#544](https://github.com/dsx-ai-factory/model-streamer/pull/544) changes the mock and its tests. A path search alone missed it.
- **Test the behavior that must survive.** [#509](https://github.com/dsx-ai-factory/model-streamer/pull/509)
  preserved wildcard expansion while fixing literal directories. [#510](https://github.com/dsx-ai-factory/model-streamer/pull/510)
  kept destination creation under the lock. Include the neighboring valid
  case in a regression. For scheduling, test the bound directly as in
  [#508](https://github.com/dsx-ai-factory/model-streamer/pull/508).
- **Check which layer owns the change.** [#443](https://github.com/dsx-ai-factory/model-streamer/pull/443#issuecomment-7611724453)
  was withdrawn to narrow the work to Azure. [#442](https://github.com/dsx-ai-factory/model-streamer/pull/442#issuecomment-7545551918)
  needed a distributed design for direct destinations. Trace provider and
  broadcast ownership before changing the common path.
- **Inspect Actions when only bots report.** On [#544](https://github.com/dsx-ai-factory/model-streamer/pull/544)
  the [PR workflow](https://github.com/dsx-ai-factory/model-streamer/actions/runs/50358549681) and
  [SPDX workflow](https://github.com/dsx-ai-factory/model-streamer/actions/runs/50358268232) both returned
  `action_required` while DCO, CodeRabbit and Greptile were green.
  Confirm the required jobs ran on the current head.
