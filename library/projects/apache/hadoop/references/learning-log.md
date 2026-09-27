# Hadoop contribution learning log

## 2026-09-19 PR Repair

- Review route: use the subsystem developer mailing list for review requests,
  rather than repeated GitHub mentions. Evidence:
  [HDFS guidance](https://github.com/apache/hadoop/pull/8310#issuecomment-5552662247)
  and [Common guidance](https://github.com/apache/hadoop/pull/8307#issuecomment-5722458015).
  Adopted in the project skill; no email sent by this run.
- Verify review fixes against the current diff, even when inline threads are
  resolved: #8307 still had four newly added JUnit assertions after an AssertJ
  request. Converted only those assertions, preserving expected values.
- CI observation, not a new universal retry rule: #8670 and #8335 failed the
  same unrelated TLS exception-type assertion. Preserve PR scope and inspect
  raw logs; do not label every red build an infrastructure outage.
- S3A validation: capability/client-configuration tests do not establish
  endpoint-specific deletion behavior. Keep the integration requirement visible
  until a supporting endpoint and exact outcome are available.

## 2026-09-19: mailing-list follow-up and baseline CI

- Live reviewer guidance directs #8307 and #8305 to common-dev and #8310 to hdfs-dev. The official https://hadoop.apache.org/mailing_lists.html page confirms those developer addresses. Use the contributor-confirmed sender deepujain@gmail.com; the connected corporate Outlook mailbox is not interchangeable.
- #8307 https://github.com/apache/hadoop/pull/8307#issuecomment-5742758485 documents a trunk-only MCP SpotBugs finding while patch checks pass. Keep overall Yetus red in reports; do not alter unrelated MCP code in the Path PR or repeatedly retrigger the deterministic baseline defect.
- Mailbox search returned unrelated results for exact issue keys, so it did not establish that earlier outreach was absent. Preserve uncertainty and prefer a reply to the existing human-authored common-dev thread when available. Automated common-issues mirrors are not evidence of developer-list outreach.
- Local TXT/EML files are prepared messages, not sent messages. A sender confirmation does not establish a working send capability.

## 2026-09-20 communication capture

Captured all four developer addresses, sender, confirmed subjects, PR coverage and
public FYI links in [communications.md](communications.md). Replaced tagged-reminder
guidance with subsystem mailing-list follow-up. Distinguish user-confirmed sends
from independently verified list delivery; MapReduce routing and actual recipient
coverage prevent the two observed communication mistakes.
