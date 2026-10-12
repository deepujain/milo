# Hadoop bootstrap report

Snapshot date: 2026-09-20
Canonical repository: https://github.com/apache/hadoop
Base branch: `trunk`

## Observed contribution contract

Hadoop contributors open PRs against `trunk` from a fork, with the PR title
beginning with the JIRA key (e.g. `HADOOP-15019. ...`). The gating check is the
Apache Yetus Jenkins precommit (`Apache Yetus` /
`continuous-integration/jenkins/pr-merge`), which runs the build, checkstyle,
and affected-module unit tests and posts "This commit looks good" on pass.
GitHub Actions also runs `build_and_test.yml` (full build, ~2.5h). Merges are
performed by committers; contributors do not self-merge. No numeric per-author
contribution cap was found in the public policies or workflows at this
snapshot. Recheck if the contribution documents, templates, or branch
protection change.

Sources: live PR check rollups on the authored queue (e.g. PR #8670),
`.github/workflows/build_and_test.yml` and `tmpl_build_and_test.yml`,
repo-root `AGENTS.md`, `BUILDING.txt` (in the working checkout).

## GitHub access path

- `gh` authenticated as `{{you.github}}` (repo, read:org, gist scopes) at bootstrap.
- [`{{you.github}}/hadoop`](https://github.com/{{you.github}}/hadoop) is a fork of
  `apache/hadoop`.
- Working checkout at `~/workspace/hadoop` (origin `{{you.github}}/hadoop`,
  upstream `apache/hadoop`); upstream `trunk` fetched at `3f440d2423`, local
  `trunk` at the fork tip `df15c5b3c5` (blobless/partial clone — the full
  clone failed on a TLS disconnect). The first run syncs to upstream trunk
  per the job bookkeeping.

## JIRA workflow gap (found 2026-09-20)

Hadoop review is JIRA-driven: a PR only enters the committers' review queues
once its issue is assigned to the contributor and marked Patch Available.
Queried live JIRA states for the nine authored PRs:

| JIRA | Status | Assignee |
| --- | --- | --- |
| HADOOP-15019 | Open | unassigned |
| YARN-11851 | Open | unassigned |
| MAPREDUCE-7486 | Open | unassigned |
| HDFS-17872 | Open | unassigned |
| HDFS-17850 | Open | unassigned |
| HDFS-17179 | Open | Bryan Beaudreault |
| HADOOP-19815 | Open | unassigned |
| HADOOP-19801 | Open | unassigned |
| HADOOP-19991 | Open | {{you.name}} (DJ) |

Eight of nine issues are Open with no owner assigned, and none are marked
Patch Available — the no-movement explanation. Repair must include JIRA
hygiene (claim, Patch Available, review requests); JIRA transitions and
review-request comments speak as the contributor and need the user's explicit
go-ahead before any run performs them.

## Architecture and ownership map

- `hadoop-common-project/hadoop-common`: core (`FileSystem`, `Path`,
  configuration, RPC, security, natives).
- `hadoop-hdfs-project/hadoop-hdfs`: NameNode, DataNode, JournalNode,
  `DFSInputStream` and other clients.
- `hadoop-yarn-project`: ResourceManager, NodeManager, schedulers.
- `hadoop-mapreduce-project`: MapReduce runtime on YARN.
- `hadoop-tools/` (e.g. `hadoop-aws`): cloud connectors such as S3A/ABFS.
- Maven multi-module build from the root `pom.xml`; `BUILDING.txt` carries the
  supported JDK/Maven versions; `.yetus/` holds the precommit personality.

## Technology and verification map

- JDK 17 and Maven 3, installed as system packages on this host (install ran at
  bootstrap; see the setup log for completion status).
- Focused module build: `mvn -DskipTests -pl <module> -am package`.
- Focused test: `mvn -Dtest=<TestClass> -pl <module> -am test`.
- Full `mvn verify` lane is expensive (hours); per-run, lean on the Yetus
  precommit report as the authoritative gate and record the lane actually used.

## Live queue at setup (2026-09-20)

Nine open authored PRs, all non-draft against `trunk`, updated 2026-09-19:

- #8670 HADOOP-15019. Honor HADOOP_USER_CLASSPATH_FIRST for deduped entries.
- #8389 YARN-11851. Make preemptable container tracking thread-safe.
- #8388 MAPREDUCE-7486. Add fast-fail guidance when cluster storage capacity is exceeded.
- #8335 HDFS-17872. Propagate tolerancePercentage to DataNode in DiskBalancer...
- #8334 HDFS-17850. Reject append when new generation stamp equals or is less...
- #8310 HDFS-17179. DFSInputStream should report CorruptMetaHeaderException a...
- #8307 HADOOP-19815. Document Path trailing slash and URI resolution semantics
- #8306 HADOOP-19801. Allow skipping recursive deletes for non-empty S3A directories.
- #8305 HADOOP-19991. S3A: Pass configuration to Configurable HTTP signers

Spans Hadoop Common, HDFS, YARN, and MapReduce JIRA components, all in the one
apache/hadoop repository.
