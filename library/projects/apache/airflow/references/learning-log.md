# Apache Airflow learning log

Decision receipts for durable rules that change future Airflow contributions.
See [continuous learning](../../../references/continuous-learning.md).

## 2026-09-01 — stale PR rebase strategy

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| Full `git rebase apache/main` on Aug-2025 PR branches (2026-09-01) exploded with thousands of conflicts; cherry-pick of fix commits onto fresh `apache/main` succeeded for #71430, #69157, #69150 | When authored branches are far behind upstream, prefer cherry-pick onto fresh `apache/main` over full rebase; push with explicit `--force-with-lease=refs/heads/<branch>:<remote-sha>` when local tracking refs are stale | No change (aligns with existing rebase guidance in project skill) |
| `sweep-maintain-pr.sh` `git merge-base` exit 1 on cherry-picked airflow branches (#69157, #69150, 2026-09-02); bare `MAINTAIN FAILED` with no REBASE/PUSH line | Cherry-pick onto fresh `main` breaks merge-base; treat `behind_by=0` via GitHub compare as current; use `gh pr update-branch --rebase` when merge-base is empty | Fixed in `sweep-maintain-pr.sh` (airflow/superset GH fallback) |

## 2026-09-02 — Serialization CI dag_maker

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| #72402 Serialization matrix failed `test_get_queued_dag_runs_includes_cancelled_backfill_runs` with `TypeError: string indices must be integers` in `SerializedDAG.bulk_write_to_db` when `dag_maker` omitted `serialized=True` | Tests that call `sync_dag_to_db` must use `dag_maker(serialized=True, ...)` so Serialization CI can bulk-write the DAG | Added note in project skill §3 Tests (**superseded below**) |
| #72402 head `9ee9cf18`: same `TypeError` persisted with `dag_maker(serialized=True)` + `sync_dag_to_db`; fix matched sibling `test_next_dagruns_to_examine_only_unpaused` (plain `DAG` + `DagModel` + `sync_dag_to_db`) | For `sync_dag_to_db` in core model tests, use plain `DAG` + explicit `DagModel`; do not pass a `dag_maker(serialized=True)` DAG into `sync_dag_to_db` | Corrected project skill §3 Tests |

## 2026-09-20 — lowest-deps failures are dependency-floor issues, not stale bases

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| #72658/#72652/#72402/#71430 all failed `test_login.py::TestCreateTokenUnparsableBody::test_form_parser_error_keeps_its_own_detail` (422 vs 400) on lowest-deps CI. Branches already contained #73258 and were based on 2026-09-17 main, not 2026-09-01. Root cause: `starlette>=1.0.1` floor (urlencoded FormParser has no max_fields bound, 2000-field body parses then fails pydantic validation as 422); main fixed via #73302 (`starlette>=1.3.1`, FormParser enforces max_fields, 400). Cherry-picking #73302 onto each PR branch fixed CI without a full rebase. | When a lowest-deps CI failure reproduces on an up-to-date branch, check the dependency floor: the job resolves minimum allowed versions, so a floor bump on main (not a rebase) is the fix. Verify by diffing the constraint file between the PR base and current main before assuming staleness. | No change (diagnostic note; consider adding to project skill troubleshooting) |

## 2026-09-20 — test_trigger_log flake is a mock-monotonic / triggerer-watchdog interaction, not a stale base

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| #72402 MySQL Serialization shard failed 5x in one day on `test_triggerer_job.py::test_trigger_log[trigger1-1-0]` with "Triggerer's async thread was blocked for 300.00 seconds" (1 failed / 2736 passed each time). The test mocks `time.monotonic` with `itertools.count(start=1, step=60)`; the triggerer blocked-thread watchdog computes fake 300s deltas from the stepped clock and logs the blocked line instead of the expected "N triggers currently running" lines. The PR's `dagrun.py` change is unrelated to the triggerer module; Postgres/SQLite shards stayed green. Five empty-commit retriggers produced five identical failures. | When `test_trigger_log` fails with the 300s blocked-thread line, diagnose it as the mocked-monotonic vs watchdog interaction, not a stale base or PR-code defect. Do not loop empty-commit retriggers indefinitely: after repeated identical outcomes, record the exact exhausted blocker (infra flake on the MySQL Serialization shard) with next owner maintainer/infra instead of a sixth retrigger. | No change (diagnostic note for CI triage) |

## 2026-09-20 — OAuth workflow-scope push workaround via fork-base branching

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| `gh` OAuth token (scopes: gist, read:org, repo) rejects any push whose new commits touch `.github/workflows/*`, including rebases onto current upstream main and new branches rooted at upstream main (fork was 454 commits behind, so new objects included workflow changes). Pushes succeeded when the new commits' trees differed from the fork's main only in non-workflow files: (a) new PR branch `fix-72031-forkbase` rooted at fork main `24d8c66e`; (b) cherry-pick of #73302 onto each existing PR branch. **Validated 2026-09-20 16:57Z:** #73396 (branch `fix-72031-forkbase`, 473 behind upstream main) reached fully green CI on its fork-rooted head `03f44185` (142 success / 0 failed, all complete) — the workaround works end-to-end; the large behind count is by design, not staleness. | If pushes are rejected for workflow-scope, root the new branch at the fork's current default branch (not upstream main) and keep pushed commits to non-workflow files. For repairs, prefer cherry-picking the minimal upstream fix commit onto the existing branch over a full rebase when the rebase only exists to pull in that fix. | No change (environment-specific; record in queue-policy notes) |

## 2026-12-01 — paired-path parity before a push that needs CI approval

| Evidence | Lesson | Skill update |
| --- | --- | --- |
| [A merged Airflow UI PR](https://github.com/apache/airflow/pull/75725) was pushed with filtered and unfiltered paths that disagreed on the structure source and counting unit, plus a duplicated helper. Review caught it after the push, so a second push sat in the maintainer CI approval queue. | Check both paths before the push, share repeated helpers, add a parity test and a superseded-attempt test, and run an independent full-diff review when CI needs maintainer approval. | Merged into the "Address every comment" rule in `lessons.md` (net 0 lines); pruned its duplicate closed-PR evidence line (net -1). |
