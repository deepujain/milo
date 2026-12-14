# Apache Iceberg learning log

## 2026-12-14 bootstrap

The contributor account had no PRs in the repository search. These lessons
come from peer work. See the [sample and limits](bootstrap-report.md#pull-request-evidence).

- **Trace the actual call path.** In [#19371](https://github.com/apache/iceberg/pull/19371#issuecomment-7646520867)
  the author removed checks that missed the affected predicate.
  [#18986](https://github.com/apache/iceberg/pull/18986#issuecomment-7514926005) covered behavior owned by Spark.
  Demonstrate that the test fails at the Iceberg boundary before the fix.
- **Check the current version and related branches.** A [review of #19490](https://github.com/apache/iceberg/pull/19490#pullrequestreview-6318734796)
  requested a narrower Spark 4.2 change. [#16220](https://github.com/apache/iceberg/pull/16220#issuecomment-7707109001)
  prompted [#19523](https://github.com/apache/iceberg/pull/19523) for older versions. Confirm which lines need
  the fix and check for existing backports before copying code across versions.
- **Check for equivalent work even when the issue is quiet.** [#19511](https://github.com/apache/iceberg/issues/19511)
  had no comments but [#19512](https://github.com/apache/iceberg/pull/19512) already changed both docs.
  [#19491](https://github.com/apache/iceberg/pull/19491#issuecomment-7649201075) duplicated the same author's
  earlier PR. Search by symptom and inspect the changed files.

Revisit these lessons after a contribution outcome or a change in
[upstream guidance](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/AGENTS.md) using the
[shared learning process](../../../../references/continuous-learning.md).
