# PR execution and verification

The shared Node engine owns PR recovery for the web and Mac interfaces. Each tracked PR has one durable `execution` record in the existing store. There is no second database or separate Mac scheduler.

An execution record names its state, next owner, next action and retry time. It includes the observed head, base, evidence fingerprint, optional live run ID and a short transition history. A record is current only while its GitHub facts still match. A new commit, changed base, review or check result invalidates it. A saved `running` label does not establish ownership: the server must also hold the execution handle. Lost repair handles become interrupted after the lease, leaving Shepherd a recoverable action.

States are `running`, `waiting`, `scheduled`, `external`, `paused`, `ready` and `done`. A project pause prevents new dispatch while retaining truthful ownership of a worker already executing. Resource and provider delays retain an automatic retry. External waits require current evidence from the existing readiness and workflow classifiers. An agent's unsupported hand-back alone cannot establish an external blocker or RFR.

The repair loop breaker counts publication attempts against the commit on GitHub. Changing a local commit, checkout or upstream base alone does not reset the count. At the configured limit, Milo preserves the candidate and watches for changed checks, reviews or a new published commit. Attempts expire after 24 hours. A manual Repair starts a fresh attempt.

Shepherd ignores standalone acknowledgements and review scheduling messages. If a project prohibits automated replies, Milo leaves personal questions to the contributor. Technical requests, conflicts and failed checks remain eligible for repair.

The watchdog reconciles records on startup and once per minute. Each pass handles at most the existing Shepherd per-tick limit, ordered by project priority. Refreshes and hosted waits read GitHub; saved Goals and publication attempts use their existing recovery controllers; other actionable PRs enter Shepherd diagnosis. Recovery reserves its retry before awaiting I/O. Repeated state reads do not move the deadline. The existing PR ownership, project pause, spending, provider quota, disk, publication and signature guards still apply. The normal Shepherd sweep remains responsible for review follow-up.

`GET /api/execution` reads current records. `POST /api/execution/reconcile` runs a bounded recovery pass. State and delta responses include the same records for both clients. Fixture servers using `MILO_DATA_DIR` require the explicit POST instead of automatic watchdog dispatch.

An explicit user grant can persist standing Repair approval through `POST /api/settings` with `repairAuthority: {projectId, enabled}`. The stored record includes the grant time and existing reviewed PR heads. Repair, Shepherd and the independent publication reviewer receive the same scoped instruction on subsequent turns. The grant does not expand a run without publication permission, authorize new issue work or merges, waive technical checks, or establish human review of future diffs. Setting `enabled: false` revokes it.

When a previous repair stopped on missing pinned submodule sources, host preparation initializes only missing or empty dependency directories in the selected PR checkout. Populated sources and symlink destinations are preserved. The resulting receipt is source preparation evidence, never build or regression proof. A failed dependency download remains available to the worker as a concrete diagnostic.

## Project verification

`library/projects/<adapter>/checks.json` owns local recipes. Existing `preflight`, `stations`, `title` and `body` declarations continue to work. Optional `requirements` declare read-only tool/environment probes with an ID, command and setup hint. A recipe's `requires` selects its probes; prerequisites marked `optional` apply only when selected. Probes time out after 15 seconds and are cached within a preflight run. They do not install tools or relocate project storage.

Examples, from a project worktree:

```sh
node /path/to/milo/scripts/ws-check.mjs <project> list
node /path/to/milo/scripts/ws-check.mjs <project> doctor --station "<check>"
node /path/to/milo/scripts/ws-check.mjs <project> preflight
node /path/to/milo/scripts/ws-check.mjs <project> station "<check>" --tests path/to/test
node /path/to/milo/scripts/ws-check.mjs <project> compare "<check>" \
  --before /path/to/baseline --after /path/to/candidate \
  --tests path/to/test --output /private/path/comparison.json --json
```

`compare` runs the identical expanded recipe sequentially in two different physical checkouts. It records actual Git heads, working-tree cleanliness, prerequisite results, exit codes and bounded command output. Both inputs must remain on distinct clean commits for verified commit evidence. Only before-fail/after-pass sets `demonstrated: true`. Two passing runs do not demonstrate a regression fix. Missing tools, failed setup, timeouts and missing test selection yield unavailable or unverified evidence, never proof that the code is fixed or that upstream must act.

The CLI exits 0 for a verified fixed or both-pass comparison, 1 for a completed product check failure, and 2 for unavailable or unverified inputs. Receipts are written with private permissions. They may contain local paths and command output and belong in local run evidence, not automatically in public comments.

Source-backed recipes cover Core and the currently Active adapters. They map only the checks named in each contract. Airflow's core test recipe does not validate every provider environment; Kubernetes needs affected package paths; Spark needs the affected sbt suite; Megatron's distributed unit recipe needs its GPU runner. Missing project environments still need approved setup. Repository readiness, hosted CI, independent review, and native/browser before-and-after screenshots retain their existing authority. These recipes do not mark any PR RFR by themselves.
