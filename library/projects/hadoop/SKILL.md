---
name: hadoop
description: Evidence-backed contribution workflow for Apache Hadoop. Use for issue selection, implementation, validation, PR maintenance, and queue replenishment in apache/hadoop.
---

# Hadoop Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/apache/hadoop
Bootstrap snapshot: trunk at setup (2026-09-20); snapshot commit recorded in the bootstrap report.

Read [the shared contribution protocol](../../references/contribution-quality.md),
and [the queue policy](references/queue-policy.md) before selecting or changing an
issue. Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence. Add durable outcome evidence to
[the learning log](references/learning-log.md).
Hadoop `repair` (and legacy `sweep`) maintains existing PRs only; `launch`
also fills eligible slots. Use the shared
[PR Repair output contract](../../references/sweep-output-contract.md).

## Readiness matrix categories

Use these ordered categories, derived from the live PR check rollups on the
authored queue (Apache Yetus via Jenkins precommit plus GitHub Actions
`build_and_test.yml`); refresh when the workflows or gates change:

| Category | Checks included |
| --- | --- |
| Yetus precommit | `Apache Yetus` / `continuous-integration/jenkins/pr-merge`: the primary gate; build, checkstyle, and affected-module unit tests; Yetus posts "This commit looks good" on pass |
| GitHub Actions build | `Build` (`build_and_test.yml`): full Maven build and test pass |
| Triage | `triage`/labeler: JIRA component labeling applied correctly |
| Test workflow notification | `Notify Test Workflow`: test-report plumbing, informational |
| Cloud endpoint qualification | For object-store changes, [Cloud-AWS](https://github.com/apache/hadoop/blob/trunk/.github/workflows/cloud_aws.yml) fork PRs require maintainer `workflow_dispatch`; skipped pull-request jobs do not prove endpoint behavior. Retain separately requested live-endpoint tests. |

Distinguish workflow-defined checks from committer review. Hadoop merges through
committers: a green Yetus run is necessary but not sufficient; committer review
and the actual merge are outside contributor control. Append the shared status
tail. Hadoop has no documented RFR/RFM labels in this adapter: report
committer-review availability for RFR, and use live Yetus plus review state for
RFM without implying merge authority.

## Contribution contract

- Work from a topic branch based on upstream `trunk`. Never develop on a fork's
  `trunk` branch. Keep commits narrow and use imperative commit subjects.
- Every PR title must begin with its JIRA key (`HADOOP-`, `HDFS-`, `YARN-`, or
  `MAPREDUCE-` plus the issue number), followed by the summary sentence. The
  JIRA issue must exist and describe the change.
- Screen every candidate against the JIRA discussion, linked development, open
  PRs, and recent merged commits. Many old JIRAs are already fixed, superseded,
  or under active committer review.
- Make the smallest related change. Do not mix formatting churn, unrelated
  cleanup, or speculative refactors into a bug fix.
- Add or update unit tests for the changed behavior; Yetus runs affected-module
  tests and checkstyle. Keep new tests deterministic: no wall-clock sleeps,
  no unguarded ports, no order dependence.
- Report security vulnerabilities privately as directed by `SECURITY.md`.
- Apache CLA/ICLA posture for GitHub PR contributions was not re-verified at
  this snapshot; recheck the published HowToContribute guide if the contributor
  docs change. The shared Pulsar workflow still requires signed, signed-off
  commits when the local identity supports it.

## Contribution comms process (JIRA-first)

Hadoop reviews are driven through JIRA, not through the GitHub PR list. A PR
without the JIRA-side workflow is effectively invisible to committers: Yetus
validates the code, but no human review starts until the issue is claimed and
flagged. The workflow, per the published HowToContribute guide (recheck it if
the contributor docs change):

1. The JIRA issue exists in the right component (`HADOOP`, `HDFS`, `YARN`,
   `MAPREDUCE`) and describes the change.
2. Assign the JIRA to yourself. An unassigned issue signals no owner.
3. Open the GitHub PR against `trunk` with the JIRA key as the title prefix.
   Yetus picks it up automatically.
4. Move the JIRA to **Patch Available** and link the PR. This is what puts the
   contribution into the committers' review queues.
5. If review stalls, ask: comment on the JIRA requesting review, then the
   `dev@hadoop.apache.org` list. Silence is not rejection; unclaimed issues
   are simply never triaged.

Verified gap 2026-09-20: of the nine authored open PRs, eight had their JIRA
in status Open with no assignee (HDFS-17179 was assigned to someone else),
and none were marked Patch Available. Only HADOOP-19991 was assigned to the
contributor. That missing JIRA workflow is the no-movement explanation.

JIRA hygiene is part of repair: a PR is not reviewable until its JIRA is
assigned to the contributor and marked Patch Available. Moving JIRA state and
posting review-request comments speak as the contributor, so they need the
user's explicit go-ahead before any run performs them; default to preparing
the exact actions (which issue, which transition, comment text) for approval.

## Architecture map

- `hadoop-common-project/hadoop-common` owns the core: `FileSystem`, `Path`,
  configuration, RPC, security, and native libraries. `hadoop-common-project`
  also holds the S3A/ABFS cloud connectors under `hadoop-tools/` (e.g.
  `hadoop-aws`).
- `hadoop-hdfs-project/hadoop-hdfs` owns the NameNode, DataNode, JournalNode,
  and clients such as `DFSInputStream`.
- `hadoop-yarn-project` owns the ResourceManager, NodeManager, schedulers,
  and application frameworks.
- `hadoop-mapreduce-project` owns the MapReduce runtime on top of YARN.
- Maven multi-module build rooted at the top-level `pom.xml`; `BUILDING.txt`
  carries the supported JDK and Maven versions. `.yetus/` holds the precommit
  personality and check configuration.

## Toolchain and verification

- JDK 17 and Maven 3 (system packages; see the bootstrap report for install
  status on this host).
- Focused module build: `mvn -DskipTests -pl <module> -am package` from the
  repository root.
- Focused test: `mvn -Dtest=<TestClass> -pl <module> -am test`.
- Full validation lane (`mvn verify` on affected modules) is expensive (hours);
  record the actual lane used per contribution and lean on the Yetus precommit
  run as the authoritative gate. Yetus results arrive on the Jenkins
  `hadoop-multibranch` job linked from the PR's `Apache Yetus` check.
- Do not infer a green Yetus from an empty or pending rollup; inspect the
  linked Jenkins report page by head SHA.

## Review expectations

- Drive the JIRA-first process above: claim the issue, mark Patch Available,
  and request review explicitly. A green Yetus run with an Open, unassigned
  JIRA gets no human review.
- Explain the current failure, the root cause, and why the patch is minimal.
- Include a focused unit test for behavioral fixes and list exact Maven
  commands in the PR body.
- Investigate committer concerns against current trunk rather than defending
  the first implementation.
- Never describe a Hadoop behavior as deprecated from a Javadoc banner alone;
  verify the governing documentation and actual compatibility impact.
- Avoid generic or AI-styled drive-by language. GitHub prose must not contain an
  em dash.

## Queue operation

- Maintain owned open PRs before taking new work.
- Target five healthy open contributions unless live repository policy or the
  user sets a lower cap. At bootstrap (2026-09-20) the authored queue held nine
  open PRs, over the target: repair and maintain them all, but add no new PRs
  until the queue drops below the cap. Launch only with independently validated,
  non-overlapping work; record evidence-backed blockers instead of
  manufacturing quota work.
- Publish independently validated, non-overlapping Hadoop PRs until the lower
  of the configured target and live contributor maximum is reached. Do not add
  a time-based publication throttle or wait for an earlier PR's CI or review.
- Check the live authored open queue and contributor maximum immediately before
  each publication; a stale count can exceed the project limit.
- Compare every prospective title and body with recent authored Hadoop PRs.
  Repeated paragraph order or interchangeable sentence scaffolding is a stop
  signal. Write from the distinct failure, root cause, owning change, preserved
  behavior, focused test, and risk; do not use cosmetic paraphrasing to make a
  shared template look different.
- Refresh JIRA, issue, and PR state immediately before implementation and again
  before push or PR creation.

## Trigger phrases

- setup hadoop
- contribute to hadoop
- repair hadoop
- fill hadoop
- train hadoop
- status hadoop
- fill hadoop
