# Grove learning log

## 2026-12-19 bootstrap

The contributor account had no PRs in the repository search. These lessons
come from peer outcomes. Revisit them after the first contribution using
the [learning protocol](../../../references/continuous-learning.md).

- **Check what the API server stores.** In [#1028](https://github.com/ai-dynamo/grove/pull/1028#issuecomment-7314076939)
  a nil value was reachable only in a fixture that skipped defaulting.
  [#1041](https://github.com/ai-dynamo/grove/pull/1041#issuecomment-7477475611) fixed repeated writes
  that defaulting actually caused. Reproduce with envtest when the bug
  depends on server behavior. Assert a second sync is quiet and that a
  genuine spec change still takes effect.
- **Trace existing work through replacement PRs.** [#881](https://github.com/ai-dynamo/grove/pull/881#issuecomment-7365756718)
  overlapped a second Kueue guide. [#1039](https://github.com/ai-dynamo/grove/pull/1039#issuecomment-7386009917)
  incorporated those commits and tested the guide on a cluster. Check
  the final files and review history even when the first PR is closed.
- **Inspect job steps as well as the result.** The same green gang scheduling
  job [skipped the docs change](https://github.com/ai-dynamo/grove/actions/runs/49592578190/job/152713888850)
  and [ran the suite for the controller](https://github.com/ai-dynamo/grove/actions/runs/49773771852/job/153342379885).
  Match the trusted branch SHA before reporting coverage.
