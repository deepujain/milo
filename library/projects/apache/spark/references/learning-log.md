# Spark learning log

## 2026-11-09: verify configuration semantics before publication

Source: https://github.com/apache/spark/pull/59047#discussion_r4126765367,
https://github.com/apache/spark/pull/59047#discussion_r4126765383,
https://github.com/apache/spark/pull/59047#discussion_r4126765389;
repair `b0be6d5c217280c000015d800ed909ebc2e777c4`, accepted upstream in
https://github.com/apache/spark/commit/4686647b3a10cec18da27a630994bccecf6660d3.
Classification: verified repair (predates the archived runs).
Observation: documentation built while misrepresenting an ineffective default,
the affected codegen stage, and an internal setting's public compatibility.
Adopted rule: trace configuration claims through declarations and runtime callers
before publication; rendering success does not establish semantic correctness.
Next action: verify defaults, guards, fallback scope and internal/public status
before presenting configuration advice. Replaced the generic pre-answer checklist;
test coverage, style and self-review remain covered by adjacent rules.

## 2026-11-09: bound evidence output and retain full logs

Source: https://github.com/apache/spark/pull/59047; its archived repair and Goal
timeline records 15,128 and 99,913 cut tokens respectively (115,041 total).
Classification: recurring pattern within the selected PR's archived runs.
Observation: broad PR queries and log excerpts exceeded output budgets, hiding
evidence behind truncation.
Adopted rule: select `gh` fields, save responses and full failed-job logs inside
the selected worktree, and read numbered excerpts with line and width limits.
Next action: retrieve only relevant fields and inspect bounded ranges from intact
saved evidence. Removed the broad page-fetch checklist, its duplicate adapter
paragraph, and the redundant statuses-before-logs bullet; the fetch sequence owns
that ordering.
