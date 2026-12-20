# Snapshot learning log

## 2026-12-19 bootstrap

These observations come from peer work. The contributor account had no PRs
in the repository search. Revisit the lessons after a first contribution
or a change in the cited policies.

- **Read claims even on unassigned issues.** [The request on #855](https://github.com/ai-dynamo/snapshot/issues/855#issuecomment-7849298288)
  and [PR #1557](https://github.com/ai-dynamo/snapshot/pull/1557) cover the same E2E filter. Check the base
  again during review. [#1053 closed](https://github.com/ai-dynamo/snapshot/pull/1053#issuecomment-7747815185)
  because [#1362](https://github.com/ai-dynamo/snapshot/pull/1362) already covered the S3 behavior under a
  broader title.
- **Verify both identity checks early.** [#1047 needed follow-up](https://github.com/ai-dynamo/snapshot/pull/1047#issuecomment-7668280843)
  even for one documentation file. [#904](https://github.com/ai-dynamo/snapshot/pull/904#issuecomment-7725898044)
  and [#905](https://github.com/ai-dynamo/snapshot/pull/905#issuecomment-7725898887) were replaced when the
  DCO app could not evaluate an inherited stack. Inspect the intended base
  and full commit range before opening a PR.
- **Test the adjacent behavior.** [#1537](https://github.com/ai-dynamo/snapshot/pull/1537) differentiated
  S3-only from mounted PVCs. [#1546](https://github.com/ai-dynamo/snapshot/pull/1546) checked the failing
  step and the underlying error. Preserve the neighboring case and update
  the operational guidance alongside a fix.

Use the [learning protocol](../../../references/continuous-learning.md)
to recheck the evidence before extending a rule.
