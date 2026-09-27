# Hadoop communication and outreach

## Channels and evidence

Official directory: https://hadoop.apache.org/mailing_lists.html

| Component | Developer list | Subscribe if needed |
| --- | --- | --- |
| Common / S3A | common-dev@hadoop.apache.org | common-dev-subscribe@hadoop.apache.org |
| HDFS | hdfs-dev@hadoop.apache.org | hdfs-dev-subscribe@hadoop.apache.org |
| YARN | yarn-dev@hadoop.apache.org | yarn-dev-subscribe@hadoop.apache.org |
| MapReduce | mapreduce-dev@hadoop.apache.org | mapreduce-dev-subscribe@hadoop.apache.org |

Use the subscribed sender `deepujain@gmail.com`, confirmed by the contributor.
Do not substitute a connected corporate mailbox. Refresh the official directory
if addresses or subscription behavior are in doubt.

Reviewers explained that GitHub mentions disappear among automated notifications:
[Steve on Common](https://github.com/apache/hadoop/pull/8307#issuecomment-5215056868),
[ctubbsii follow-up](https://github.com/apache/hadoop/pull/8307#issuecomment-5722458015),
and [Steve on HDFS](https://github.com/apache/hadoop/pull/8310#issuecomment-5552662247).
These are reviewer-routing instructions, not permission for repeated email nudges.
Automated common-issues mirrors do not establish developer-list outreach.

## Message format

For related PRs, prefer one message per subsystem, without cross-posting the same
request. Use an existing human-authored thread where available. Supply To,
Subject and a copy-ready body when the user will send manually.

For each PR include a link, the specific behavior changed, current CI and focused
validation, and a concrete request: review, committer assessment, or integration
help. Do not equate green CI with approval, or patch checks with an entirely green
build. Identify unrelated failures with evidence. Keep integration prerequisites
and reviewer-requested PR splits visible.

Record the recipient, sender, subject, covered PRs, date, and evidence of sending.
Label prepared and sent states separately. Verify coverage against the actual
email recipients, not the number of emails. Post an FYI on the PR where outreach
was requested only once sending is established. Do not invent Message-IDs or
archive links when only user confirmation is available.

## Confirmed outreach: 2026-09-19

Sender: Deepak Jain <deepujain@gmail.com>.
Evidence: user confirmation and screenshots of four outgoing messages in this
Hadoop task; delivery to the list/archive and subscription status were not
independently verified. These are historical receipts, not current CI claims.

| Recipient | Subject | PRs covered |
| --- | --- | --- |
| common-dev@hadoop.apache.org | Review requests: classpath ordering, Path documentation, and S3A signers | #8670, #8307, #8305; #8306 integration guidance |
| hdfs-dev@hadoop.apache.org | Review requests: DiskBalancer tolerance, append validation, and corrupt metadata reporting | #8335, #8334, #8310 |
| yarn-dev@hadoop.apache.org | Review request: YARN-11851 thread-safe preemptable container tracking | #8389 |
| mapreduce-dev@hadoop.apache.org | Review request: MAPREDUCE-7486 storage-capacity fast-fail guidance | #8388 |

All nine PRs in that queue were covered by the four messages. The initial three
messages omitted HDFS, not MapReduce; inspect recipients before inferring coverage.
The HDFS FYI was posted before that send was confirmed, then the user sent the
missing message. Future follow-ups must verify first.

GitHub FYIs: [#8307](https://github.com/apache/hadoop/pull/8307#issuecomment-5742808620),
[#8310](https://github.com/apache/hadoop/pull/8310#issuecomment-5742808698),
[#8305](https://github.com/apache/hadoop/pull/8305#issuecomment-5742808872).

## Tracking and scope lessons

- A valid follow-up may need its own JIRA even when the original issue is resolved.
  #8305 was reopened and retitled for HADOOP-19991 after the original HADOOP-19805
  was resolved. Do not abandon valid work solely because the tracking ticket is
  missing; create or prepare it and preserve the PR. Verify referenced keys:
  the reviewer mentioned HADOOP-19085, an unrelated benchmark issue.
- Preserve the requested split between #8306 deletion behavior and #8417 custom
  request headers. CI alone does not establish VAST endpoint behavior.
