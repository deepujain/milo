# Hadoop learning log

Outcome evidence for the Hadoop contribution queue. Newest entries first.

## 2026-09-23T17:45Z - #8335 rerun confirmed: 6h-timeout job passed on attempt 2

- The 12:44Z `rerun-failed-jobs` recovery for #8335 (fork run 35821799315,
  "Test hdfs - slow" cancelled at the 6h job timeout) completed: attempt 2
  went fully green at 15:01Z (all 19 jobs success) and the PR-level Build
  check flipped pass via the update_build_status.yml schedule tick. The
  cancelled slow-suite job was pure GitHub Actions timeout, not a test
  regression: no rebase, no code change, no push needed. The existing lesson
  (2026-09-23T12:50Z) is confirmed end to end; no adapter change warranted.
- #8307 head 8f68aa30 unchanged; Yetus check run still points at Jenkins
  build 16 (trunk-baseline spotbugs -1, retry budget exhausted). No new
  action; exhausted blocker stands.

## 2026-09-23T10:48Z - #8310 "Test other" flake: HBase "Zombie HRegionServer" teardown hang

- Fork run 35821822299 (#8310, head e0d0e3f7) completed failure at ~10:44Z when
  the `Test other (Java 17)` job (107055462800) died at 10:13:27Z with exit 1
  after an HBase "Zombie HRegionServer" teardown thread dump. Forensics: 617
  "Tests run:" lines with zero non-zero Failures/Errors; hadoop-aws module
  reported "Tests run: 311, Failures: 0, Errors: 0, Skipped: 70"; no test
  assertion failure in the 22k-line log. The HDFS-17179 patch (HDFS DataNode
  corrupt-meta-header reporting) is never touched by the hadoop-aws/HBase test
  paths, and Yetus (the affected-module gate) was +1 on the same head (build
  25, 10:05Z). Classified as an unrelated infra flake per the 2026-09-22
  lesson: no code change, no re-push. Bounded repair launched: `gh run rerun
  --failed` against the fork run (failed job only), attempt 2 queued at
  10:48:20Z.
- Extends the 2026-09-22 "unrelated Build flake" lesson to a new flake mode:
  HBase minicluster zombie-regionserver teardown killing the forked surefire
  JVM. The forensics path (fork-run jobs API -> failed-job log -> confirm no
  patch-module failures -> rerun failed jobs only) worked end to end again.
  No adapter update warranted.

## 2026-09-21 — Yetus trunk-baseline -1 is base-owned; Jenkins API reachable this run

- #8307 Yetus builds 12 and 13 both concluded overall -1 driven solely by the
  trunk baseline: 1 extant spotbugs warning (`SE_BAD_FIELD` on
  `McpHttpServlet.requestHandler` in `hadoop-common-project/hadoop-common`)
  present at the base (`deb4fb94` for build 12, `2fc3bb28fbf` for build 13).
  Every patch-side check passed in build 13 (unit 23m40s, patch spotbugs +1,
  checkstyle, javadoc, both-JDK compiles). A docs-only PR can never fix a
  trunk-code warning; re-pushing/retriggering against an unchanged base
  deterministically reproduces -1, so a fresh Yetus run is meaningful only
  after the trunk baseline clears the warning or the base moves. Retriggering
  Yetus as the contributor is limited to a push (no Jenkins rebuild perms);
  do not burn it on an unchanged base.
- `ci-hadoop.apache.org` Jenkins report/API endpoints were reachable from this
  host this run (builds 12/13 reports and the build API fetched fine); the
  2026-09-20 18:55Z unreachability looks intermittent/proxy-dependent, not a
  hard host limitation — retry rather than treating it as blocked.
- Fork `Build` rerun forensics path confirmed end to end: `gh run rerun
  --failed` on fork run 35640837904 (attempt 2) completed `success` and the
  PR-level `Build` check flipped pass.

## 2026-09-20 — JIRA-first comms process added (user correction)

- the user pointed out the adapter missed Hadoop's actual comms process: reviews
  are JIRA-driven, and the nine PRs stalled because only GitHub PRs were
  opened, without the JIRA workflow (claim issue, Patch Available) or dev-list
  outreach.
- Verified live: 8 of 9 JIRAs are status Open with no assignee (HDFS-17179
  assigned to someone else); none marked Patch Available; only HADOOP-19991
  assigned to the user. Added a "Contribution comms process (JIRA-first)"
  section to the adapter plus the evidence table in the bootstrap report.
- JIRA transitions/comments speak as the contributor: runs prepare the exact
  actions for approval by default; performing them needs the user's explicit
  go-ahead (and JIRA auth on this host, which is not yet set up).

## 2026-09-20 — Bootstrap

- Project bootstrapped with queue target 5 (Starfighter default; no user-confirmed
  override). Live queue at setup: 9 open authored PRs against `trunk`
  (#8670, #8389, #8388, #8335, #8334, #8310, #8307, #8306, #8305), over the
  cap — repair maintains all; replenish adds nothing until the queue drops
  below 5.
- Working checkout `~/workspace/hadoop` bootstrapped (origin
  `{{you.github}}/hadoop` fork, upstream `apache/hadoop`; upstream/trunk at
  `3f440d2423`, local trunk at fork tip `df15c5b3c5` — blobless clone after
  the full clone failed on a TLS disconnect).
- Gating check is Apache Yetus Jenkins precommit ("This commit looks good");
  GitHub Actions `build_and_test.yml` runs in parallel. Merges go through
  committers.
- Toolchain on this host: JDK 17 + Maven 3 (system packages); full `mvn verify`
  lane still to be proven on a real contribution.

## 2026-09-20 — First scheduled repair run

- The `Build` (`build_and_test.yml`) check runs for fork PRs live in the fork
  repo (`{{you.github}}/hadoop` Actions), not `apache/hadoop`: failure forensics
  must query `repos/{{you.github}}/hadoop/actions/...` (the check-run ID on
  apache/hadoop is not a job ID there). The legacy `github.com/apache/hadoop/
  runs/<id>` URL is a JS redirect; go straight to the fork run page.
- `rerun-failed-jobs` POST is permitted on fork runs and is the supported
  retrigger for unrelated flakes (2026-09-20: reran #8389's `Test` job —
  `TestZKDelegationTokenSecretManager` ZK timing flake in hadoop-common
  security, unrelated to the YARN change — and #8305's `Build Image`/`Build
  Only` jobs — Docker Buildx/container-init infra failures, unrelated to the
  S3A change). Yetus was green on both heads, so no code change was made.
- Yetus `spotbugs` -1 on a *trunk-baseline* warning (`SE_BAD_FIELD` on
  `McpHttpServlet.requestHandler`, seen on #8307 build 12) is not
  contributor-repairable inside the PR; fixing unrelated trunk code would be
  out-of-scope churn. Record as external blocker (committer waiver or
  trunk-side fix), with the evidence link in the PR.
- `CHANGES_REQUESTED` review decisions can be stale: on #8306 and #8307 all
  review threads were resolved and findings addressed, so the matrix reports
  them as stale rather than active repair.
- An approval is not current just because a review exists: on #8305 (2026-09-20)
  ctubbsii's approval was on commit 82202ffe while the PR head was 2d180683, so
  `reviewDecision` correctly reported no current approval. Before reporting
  "Approved" in Human review, compare the review's REST `commit_id` against the
  PR's current head SHA; a stale-dated approval that predates newer commits
  reads as "review required".

## 2026-09-21 — Trunk-baseline blockers can clear; verify before waiting

- A trunk-baseline check failure is not automatically an exhausted blocker.
  Before recording "wait for trunk," verify the baseline against a recently
  merged PR's hadoop-yetus comment: spotbugs "trunk passed" (as on #8741,
  merged 2026-09-21, +1 overall) means the baseline is clean and the right
  move is a bounded retrigger of the affected PR, not continued waiting.
- Supported retrigger for a failed Yetus gate when no comment trigger exists:
  content-identical `git commit --amend --no-edit` on the fork branch and
  push with `--force-with-lease` after verifying the remote head is unchanged.
  (2026-09-21: #8307 `deb4fb94` -> `eb60c5788de` after the `SE_BAD_FIELD`
  trunk-baseline warning cleared; unsigned commits match the branch's existing
  convention; git identity must be supplied via `-c` since no repo/global
  identity is configured on this host.)

## 2026-09-22 — A Yetus "does not apply to trunk" -1 can be a corrupt patch download

- A Yetus "does not apply to trunk / rebase required?" -1 arriving within
  minutes of a push, on a head the contributor knows applies cleanly, warrants
  checking the Jenkins console before rebasing: on 2026-09-22, #8305's build 3
  -1'd because Jenkins downloaded a GitHub HTML page as out/input.patch and
  stopped before any tests ran. The correct response was a content-identical
  retry push (the user: `f6d5dbe1` -> `b0ed8adf`), not a rebase or source change.
- If the patch-retrieval flake recurs on the retry, the retrigger is exhausted
  and the issue escalates to Hadoop Jenkins infra — never a third blind push.

## 2026-09-22 — GitHub Actions full-build failures in modules the patch never touches

- When `build_and_test.yml` Build fails in a module unrelated to the patch
  (2026-09-22: #8305 HADOOP-19991, an S3A-signer change in hadoop-common/aws,
  failed only in `Test yarn-server-rm (Java 17)` via
  `TestLeafQueue.testMaxApplicationsWithNodeLabels` Mockito
  `WrongTypeOfReturnValue` race), do not re-push: the bounded supported repair
  is `gh run rerun --failed` against the fork workflow run backing the PR
  check-run (the PR's Build check-run `details_url`/`output` points at the
  fork's `runs/` URL; resolve the matching `databaseId` via `gh run list`).
  Re-run the failed job only, never the whole matrix, and record the queued
  job as the cycle's active action.

## 2026-09-22 — Fork workflow runs are invisible to the upstream Actions API

- A PR's `Build` check-run resolves to a workflow run in the *fork* repo
  ({{you.github}}/hadoop), not apache/hadoop. `gh api repos/apache/hadoop/actions/runs/<id>/...`
  404s on it. Job inspection and `gh run rerun --failed` must target
  `repos/{{you.github}}/hadoop/actions/runs/<id>` (2026-09-22: #8305 rerun job
  `106888729415` verified `in_progress` only via the fork repo).

## 2026-09-22 — Another unrelated Build flake cleared via fork rerun

- #8307 `Build` failed on `943f933c` in `TestSSLHttpServerMTLS.testUntrustedClientIsRejected`:
  expected `SSLHandshakeException`, got `SocketException: Broken pipe` — an MTLS
  handshake-teardown timing race, unrelated to the PR's Path URI-resolution
  docs/AssertJ-test change. Failed identically across 3 surefire reruns inside
  the same job. Reran the failed job only via `gh run rerun --failed` against
  the fork run (35770183992), following the established path; no code change.

## 2026-09-22 — Trunk-baseline Yetus votes can fail a PR even when the patch is clean

- #8307 Jenkins Yetus build #14 completed with overall -1 ("This commit cannot be built"):
  the *trunk-baseline* `spotbugs` personality voted -1 on "hadoop-common-project/hadoop-common
  in trunk has 1 extant spotbugs warnings" (`SE_BAD_FIELD` in `org.apache.hadoop.mcp.McpHttpServlet`,
  introduced to trunk by merged PR #8665 / YARN-11977, still present on current trunk `2fc3bb28fbf`).
  The *patch-side* `spotbugs` personality voted +1 with 0 new warnings; compile, checkstyle,
  javadoc, unit tests all passed on the patch. So a red Yetus vote does not always mean a
  contributor-owned defect: read the report to distinguish trunk-baseline failures from patch failures.
- The trunk warning blocks every trunk PR's Yetus precommit vote until a committer fixes it in
  trunk (e.g. makes `McpHttpServlet.requestHandler` transient or the field type serializable).
  A Jenkins retrigger is deterministic against current trunk, so the correct repair-cycle action
  is naming the exact blocker and its owner (Hadoop committers), not another rerun.

## 2026-09-22 — The upstream `Build` check mirrors the fork run and can lag it

- The PR-level `Build` check run in apache/hadoop is not produced by an upstream
  build: `notify_test_workflow.yml` ("PR update", pull_request_target) creates it
  from the fork run's state, and `update_build_status.yml` (schedule, every 15 min)
  keeps its conclusion in sync with the fork `build_and_test.yml` run. After the
  #8307 fork rerun went fully green (00:03:58Z), the PR `Build` check still showed
  FAILURE from the stale attempt-1 result until the 00:48Z schedule tick flipped it
  to success. A stale `Build` FAILURE is not a fresh failure: always read the fork
  run's current state and the check run's conclusion before acting.
- API quirk: the failing `Build` job/check-run is listed under the labeler "PR"
  workflow run's job list (run 35770188148), even though labeler.yml defines only a
  `triage` job. The check run's summary field ("[See test results](<fork run URL>)")
  is the reliable pointer to the real source run.

## 2026-09-22 — Trunk-baseline spotbugs votes can contradict each other on identical trunk

- #8307 Yetus build 14 (2026-09-22T23:34Z, head 943f933c) voted -1 overall on
  "hadoop-common-project/hadoop-common in trunk has 1 extant spotbugs warnings"
  (the SE_BAD_FIELD warning on McpHttpServlet.requestHandler from #8665);
  patch-side spotbugs +1, all other personalities +1. But merged PR #8672's
  Yetus build 6 (2026-09-22T21:45Z, ~2h earlier) reported spotbugs
  "trunk passed" with +1 overall on the SAME trunk (2fc3bb28fbf). The
  trunk-baseline personality is therefore not deterministic: a -1 there does
  not prove the current trunk is dirty.
- Repair consequence: before declaring a trunk-baseline -1 deterministic (and
  skipping the retrigger in favor of naming an exhausted blocker), verify the
  baseline against a recently merged PR's hadoop-yetus comment. When the
  evidence contradicts determinism, one bounded content-identical retry push
  (amend + force-with-lease, remote head verified unchanged) is the right move;
  this run pushed #8307 943f933ccc2 -> 63200539e03. If build 15 -1s again on
  trunk-baseline, record the exhausted blocker (committer trunk fix/waiver).
- Amend hygiene note: for single-commit PR branches, `git commit --amend`
  yields a new root commit with identical tree — that is correct, not broken.
  Verify with `git diff <old> <new>` (empty) before pushing; remote head must
  be re-verified immediately before `--force-with-lease`.
- Jenkins reachability is intermittent/proxy-dependent (this run: exit 52 /
  HTTP 000 on API and consoleText); when down, read Yetus votes from the
  GitHub check runs + hadoop-yetus PR comments (same data, minus the Jenkins
  report detail).

## 2026-09-23T05:56Z - correction: orphan commits DO destroy branch ancestry (supersedes the 04:50Z amend-hygiene note)

- The 04:50Z run's note claimed a detached-worktree amend producing a parentless
  (root) commit with identical tree is "correct, not broken". It was not: the
  orphan retry push for #8307 (943f933ccc2 -> 63200539e03) destroyed the fork
  branch's commit ancestry ("the fork branch lost its commit ancestry"), forcing
  a full rebuild of all 9 PR branches at 05:09-05:18Z (re-created commits on
  trunk bases, empty Trigger-CI commits, fresh Yetus + GHA runs on every PR).
- Rule going forward: never push an ancestry-destroying commit (parentless root
  commit, or any history rewrite that drops the trunk merge-base) to a PR
  branch. A content-identical retry must preserve ancestry: either `git commit
  --amend` on the real branch (keeps the parent) or an empty commit on top of
  the existing head, then `--force-with-lease` after re-verifying the remote
  head. Verify ancestry, not just the tree: `git merge-base --is-ancestor
  <trunk> <new-head>` and `git rev-list --count <new-head>..<trunk>` for the
  behind count.
- Verification method that worked this run: `git diff <old-head> <new-head>`
  must be empty for a pure rebuild (byte-identical trees confirmed for 8/9
  PRs); for a rebase onto a new trunk, compare the added/removed content lines
  of `<old-base>..<old-head>` vs `<new-base>..<new-head>` (identical 138 lines
  for #8307). Confirm empty commits are empty with `git diff <parent> <head>`.
- Jenkins reachability from this host recovered: ci-hadoop.apache.org API
  returned HTTP 200 via direct curl this run (previous run: proxy exit 52).
  The multibranch `lastBuild/api/json` gives build number, building flag,
  result, and timestamp per PR job - use it as the Yetus authority when the
  GitHub check-runs rollup has no Yetus entry on a fresh head.

## 2026-09-23T09:47Z — #8307 retry budget exhausted: trunk-baseline spotbugs -1 on build 16

- #8307 Yetus build 16 (the post-rebuild retry on restored head 8f68aa30,
  started ~05:17Z, completed 09:28Z) voted -1 overall. Patch side fully
  green: compile (both JDKs), javac, checkstyle (0 new), javadoc, mvnsite,
  spotbugs +1, unit (hadoop-common 24m01s, hadoop-hdfs-client 3m10s),
  shadedclient, asflicense. The only -1 is the trunk-baseline spotbugs
  personality: "hadoop-common-project/hadoop-common in trunk has 1 extant
  spotbugs warnings" (SE_BAD_FIELD on org.apache.hadoop.mcp.McpHttpServlet.
  requestHandler, introduced by merged #8665/YARN-11977).
- Per the 2026-09-22 rule ("if the retry -1s again on trunk-baseline, record
  the exhausted blocker"), no new push: exhausted blocker recorded with
  owner = Hadoop committers (trunk-side fix or waiver). The PR head needs
  nothing further from the contributor.
- Non-determinism re-confirmed: same-morning builds 16 on #8335 and #8334
  (also post-rebuild heads) voted +1 with "trunk passed" on the spotbugs
  trunk personality. The trunk-baseline spotbugs vote is not a reliable
  signal of current trunk state.
- #8307 fork GHA run 35821688021 completed success on the current head
  (09:31Z) while the PR-level Build check still showed pending: the
  update_build_status.yml schedule was healthy (success 09:23Z, next tick
  queued 09:41Z), so this was ordinary mirror lag, not a broken sync.

## 2026-09-23T12:50Z — #8335 fork "Test hdfs - slow" cancelled = 6h job timeout; #8310 infra-flake confirmed

- #8335 fork run 35821799315 (attempt 1, created 05:17Z) ended
  `cancelled` at 11:49Z: the "Test hdfs - slow (Java 17)" job was cancelled
  after ~6.5h with every other job success (common, hdfs-other, hdfs-rbf,
  mr, yarn-server-rm, other, build-only variants). This is the GitHub
  Actions 6-hour job execution limit, not a test failure: a single
  `cancelled` job with ~6h elapsed on the slow-hdfs suite = job timeout,
  rerunnable infra event. Treat as completed failure per the output
  contract; `rerun-failed-jobs` relaunches only that job (attempt 2 queued
  12:44Z this run). Do not treat a cancelled slow-suite job as a code
  regression or evidence for a rebase.
- #8310 fork run 35821822299 attempt 2 completed success at 12:17Z after
  attempt 1 failed on an unrelated HBase "Zombie HRegionServer" teardown
  hang with zero test assertion failures: confirms the hang was
  infra-flake, not PR-owned. The rerun-failed-jobs recovery path for
  flaky-teardown failures is validated again.
