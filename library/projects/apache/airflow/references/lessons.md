# Apache Airflow lessons

Detailed lessons moved out of the project skill, grouped by topic. PR and issue
numbers are evidence only. Decision receipts live in the
[learning log](learning-log.md); adoption rules are in
[continuous learning](../../../../references/continuous-learning.md).

## Closed-loop PR quality loop

Use this loop for both new Airflow PRs and existing PR sweeps:

1. **Prove the issue shape before editing.** Turn the issue into a concrete failing path, log line, traceback, test gap, or runtime workflow before changing code.
2. **Verify version and branch target.** If the issue reports Airflow 2.x or a provider release, reproduce on that branch or a supported equivalent before using `main`. If the old bug no longer reproduces on `main`, do not file a `Fixes #NNNNN` PR for an adjacent cleanup unless a maintainer asks for it.
3. **Match existing patterns.** Inspect nearby Airflow/provider tests, SDK imports, deprecation patterns, provider boundaries, and docs/tests expectations before adding a new pattern.
4. **Pre-answer reviewer and bot concerns.** Before opening or updating the PR, ask what reviewers, ruff, mypy, prek, provider tests, and docs checks are likely to flag: missing marker, wrong project, import-time optional dependency failure, stale chart expectation, over-broad scope, or unvalidated runtime behavior.
5. **Test the bug, the non-bug, and the edge seam.** Prefer a regression test for the reported failure, keep an existing happy path green, and cover one boundary/negative case when the fix changes branching, config, auth, provider imports, Helm/K8s behavior, or executor/runtime behavior.
6. **Self-review before commit.** Run `git diff --check`, read the final diff as a reviewer, and remove accidental refactors, dead code, debug output, unrelated formatting, and untracked PR body files from the commit.
7. **Close the loop after push.** Re-read live CI and review comments on the current head. If feedback is actionable, fix it. If a red check is stale/cancelled/unrelated, verify the current head and retrigger with the least-invasive safe action, usually an empty commit when direct rerun is unavailable.
8. **Report exact state.** End with which PRs are green, which are rerunning, which still have actionable comments, and which are blocked by permissions, infrastructure, or maintainer direction.

## Pre-check fallbacks

prek (S4c), when local hooks fail due to env (missing `rich`, `yaml`, `astor`, `packaging`, or script bugs), either:

- Install deps in the prek environment, or
- Run with skips: `SKIP=check-min-python-version,replace-bad-characters,... SKIP_BREEZE_PREK_HOOKS=true prek run --from-ref main --stage pre-commit` (see project docs for full SKIP list), or
- Proceed with commit/push using `--no-verify` and **rely on CI** to run the real checks.

Provider tests (S4d):

- If `uv` is missing system dependencies, run: `breeze run pytest <provider-test-path> -xvs` (e.g. `breeze run pytest providers/google/tests/unit/google/cloud/operators/test_dataproc.py -xvs`).
- `breeze` requires Docker (e.g. Colima) and **Docker Compose V2** (`docker compose`, not v1). If `breeze` is not on PATH: `uv tool install -e ./dev/breeze` or use the repo's recommended install.
- If Docker is unavailable locally, ensure static checks pass and rely on CI for provider tests.

## Evidence options for environment-sensitive fixes

- Before commit/push for those issues, collect at least one piece of **realistic evidence**:
  - reproduce and verify the fix in a **real Celery / docker-compose / Breeze / integration-style environment**, or
  - add or update an **integration/system test** that exercises the real failing code path, or
  - reproduce the exact failure locally and show it no longer happens after the change.
- If you cannot produce that evidence, **do not open a ready PR**. Either:
  - stop and tell the user what evidence is missing, or
  - keep the work local / draft-only with an explicit note that the fix was **not validated in a real environment**.
- For **Celery worker / broker / queue-health** issues specifically: prove the behavior with a real Celery worker and broker setup. A pure unit-test-only change is not enough evidence for opening a confident PR.

## Design and scope

- **Fix direction:** Consider whether the minimal "symptom" fix is what maintainers want. Sometimes the better fix is the opposite: e.g. instead of extending a behavior to more components, remove it from components that don't need it. Check existing patterns in the codebase for *which components* get a given config or annotation, not only syntax.
- **Root-cause direction:** Do not hide a symptom when maintainers want the real compatibility or behavior fixed. For example, deferring a broken optional import may be wrong if the issue asks for Python compatibility; fixing the dependency compatibility or skipping the issue is better than masking it.
- **Scope:** Make only the changes needed; keep the PR easy to review. If the issue suggests one approach but the codebase pattern suggests another (e.g. "only component X and Y need this"), prefer aligning with the pattern.

## Issue selection

- **Do not filter by "good first issue"** -- that pool is heavily contested. Most issues already have PRs or are assigned within hours. Search all open bugs broadly using `no:assignee` and verify 0 PRs (open or closed) before picking.
- **`priority:high` bugs are good targets** -- they are impactful, usually well-described, and often unclaimed because contributors shy away from them. Issues like #63921 (secrets not masked in task logs) had 0 PRs and a clear culprit identified by the reporter.
- **Check comments for competing contributors.** Even without a linked PR, a comment like "I'd love to contribute" may signal someone is working on it. If no PR appears within a day, it's fair game.
- **Verify 0 PRs means 0 open AND 0 closed.** A closed PR may indicate a failed attempt with useful context (reviewer feedback, rejected approach).
- **Do not use an old issue as cover for a different cleanup.** PR #69158 was closed because the 2.x UI failure was not reproduced and the main-branch change only addressed an adjacent `None` display behavior. If the reproduced behavior differs from the issue, state that before coding and either skip, ask, or open only with a clear "does not fix X" scope.
- **Version labels matter.** If an issue is labeled `affected_version:main_branch`, targeting `main` is normal. If the report is for 2.9/2.10/2.11, first decide whether the PR should target `main`, `v2-11-test`, or no PR at all.
## Closure patterns to avoid

- **Factually wrong docs are worse than no docs PR.** PR #64704 was closed because the Task SDK publishing clarification was wrong even though the docs checks passed. For docs, prove the statement against the real publishing/build path or maintainer guidance before opening.
- **Duplicate PRs burn trust quickly.** PRs like #63201, #64307, #64306, #64304, #64282, and #64279 were closed as duplicates. Search issue timelines, linked PRs, and closed PRs before starting, and close your own duplicate immediately if you discover one.
- **Wrong-fix-direction PRs should be skipped, not polished.** PR #64277 hid an import failure when maintainers wanted actual Python 3.14 compatibility. If the likely fix direction is uncertain, ask or skip instead of filing a plausible workaround.
- **Environment-sensitive fixes need environment proof.** PR #64305 was closed because the Celery health-check change did not show evidence from a real Celery/broker setup and ignored linked PR discussion. Unit tests alone are not enough for executor, broker, auth, Helm/K8s, or networking behavior.
- **Tiny UI polish still needs exact geometry proof.** PR #69159 was closed because a switch contrast fix still left the switch control circle off-center. For control contrast fixes, prefer non-layout-affecting styles such as inset shadow or outline over real borders, and do not ask for review or reopen until screenshots or pixel/DOM checks prove the exact requested alignment/layout state.

## Review handling

- **Be open to reversing the approach.** Reviewers may suggest the opposite fix (e.g. "don't add X here; remove X from places that don't need it"). Treat that as valid design feedback and rework the PR accordingly; don't defend the original approach unless there's a strong reason.
- **Address every comment, and every sibling path.** If a reviewer asks for a follow-up (e.g. "Y also doesn't need this"), apply the same logic to Y. Before any push, check that paired paths (filtered and unfiltered, old and new attempt) read the same structure source and use the same counting unit, share a repeated helper, and have a parity test plus a superseded-attempt test. A PR whose CI needs maintainer approval gets an independent full-diff review first, because each extra push queues another approval.
- **Title changes by maintainers are normal.** A maintainer may change the PR title to match the final scope (e.g. from "Add X to A, B, C" to "Remove X from A, B, C"). No need to object.
- **Update tests when behavior changes.** If your rework changes which code paths or components get a config/annotation, update the relevant test expectations (e.g. helm test assertions) so CI stays green.
- **Rebase and retest before adding more code.** For an existing PR, first rebase onto current `apache/main` and rerun the closest relevant local check. Do not assume the branch needs new edits until the rebased branch still reproduces the problem.

## PR comment style

- Keep routine progress and validation details in Starfighter. Leave out test counts, generic passing-check summaries, and nanosecond timing differences without a meaningful impact.
- If a maintainer needs an answer, surface the exact question and the new behavioral evidence privately for the user. Do not generate a public reply. Preserve useful evidence and the required disclosure in the PR body.

## UI repro follow-through

- Treat a reviewer screenshot request as a mini end-to-end repro, not just a picture task. Drive the same route a user would use, inspect the API responses behind that route, and verify the UI state the reviewer cares about.
- If the first screenshot contradicts the expected fix, keep digging. For example, PR #69158 fixed mapped task list responses, but the mapped task Details tab used the try-details response and still displayed `executor_config` as `None`. The correct action was to extend the serializer/test coverage to `TaskInstanceHistoryResponse` before posting screenshots.
- When an older bug report no longer reproduces as the original hard failure on current main, say so plainly in the PR description and show the current-main failure shape that the PR actually fixes.
- Treat a Grid or Graph task summary without `dag_version_number` as a structural placeholder, not a guaranteed TaskInstance. Route that node to the generic task overview instead of constructing a run-level TaskInstance URL, and cover both Grid and Graph navigation.

## CI triage

- **If Actions logs are blocked, say so immediately.** If `gh` is unauthenticated or GitHub log access is otherwise unavailable, say that explicitly and ask the user either to authenticate `gh` or paste the failing check names/log snippets. Do not make the user guess why you cannot see the failures.
- **Handle stale/cancelled duplicate statuses deliberately.** If a newer check with the same name passed but an older cancelled/failing status still makes the PR red, verify the current head SHA. If direct rerun is unavailable, use a no-code empty commit to refresh checks and record the reason privately in Starfighter.
- **Check statuses, then logs.** Start with PR/commit statuses to identify the failing jobs before looking for review comments.
- **Verify the semantic result of automatic backports.** Airflow's `Automatic Backport` workflow can conclude `success` after handling a cherry-pick conflict and posting a `Backport failed to create` comment. Confirm that a backport PR was actually created, and inspect the PR comment plus the `Run backport script` output before reporting success.
- **If local CI wrappers are blocked by Docker, still run the closest direct check you can.** For example, if `mypy-providers` via Breeze cannot run because Docker is unavailable, run direct `mypy` on the changed files plus the relevant targeted tests and note the limitation.
- **Start with the narrowest relevant local validation.** Run the smallest targeted test/check that covers the changed behavior first, then widen only if needed. If a broader suite fails for an unrelated local reason, record the scoped passing checks and call out the residual risk explicitly.

## Testing gotchas

- **`@pytest.mark.enable_redact` is required** for any test that calls `redact()` or `add_mask()` and expects actual masking. Without this marker, `SecretsMasker.redact` is mocked as a passthrough (no-op) by the `tests_common` pytest plugin. The test will silently pass without actually testing masking behavior.
- **`sync_dag_to_db` in core model tests:** when a test calls `sync_dag_to_db`, prefer a plain `DAG` plus explicit `DagModel` setup (see `test_next_dagruns_to_examine_only_unpaused` in `test_dagrun.py`). Do **not** combine `dag_maker(serialized=True, ...)` with `sync_dag_to_db`; Serialization CI fails in `SerializedDAG.bulk_write_to_db` with `TypeError: string indices must be integers` at `collection.py:631` (#72402).
- **For cross-provider regressions, test from the consumer's project too.** If provider A breaks because provider B imports something eagerly at module import time, `uv run --project providers/B ...` may miss the real failure. Reproduce and smoke-test from the package that users actually import.
- **For UI Vitest setup timeouts or load-sensitive failures, use bounded recovery:**
  1. Match Node to the UI CI workflow and use the pinned pnpm with the frozen lockfile in the isolated worktree before trying alternate runtimes.
  2. Run the failing file with `pnpm test <test-file> --maxWorkers=1`; inspect the failing hook, setup/import timings, and available CPU/memory for setup or resource pressure.
  3. Only if that evidence supports setup or resource pressure, retry the file once with `--hookTimeout=120000`. After it passes, retry the required suite once with `pnpm test --maxWorkers=2 --hookTimeout=120000`.
  4. Keep assertions and repository test configuration unchanged. Report persistent failures with their evidence instead of cycling runtime/worker/timeout variants; record versions, flags, and isolated/full-suite results separately.
  Evidence: the [public UI validation record](https://github.com/apache/airflow/pull/75727) reports 2,359 passing tests across 278 files on Node 24 with two workers and a 120-second hook timeout, without application or test changes.
- **Prefer a clean final PR history.** Iterate locally as needed, but before the final push prefer squashing the branch to one clean issue-referenced commit unless there is a clear reason to preserve multiple commits.
- **Show the exact failing request or command.** For API/UI bugs, capture the network request, response status/body, traceback, or UI failure path that fails before the fix. A screenshot of an adjacent UI state is not enough if the issue is about a failing request or older branch behavior.

## Code patterns (Airflow 3.x)

- **`airflow.sdk` vs `airflow.models`:** Airflow 3.x deprecates many `airflow.models` APIs in favor of `airflow.sdk`. When fixing code or docs, use SDK imports (e.g. `from airflow.sdk import Connection` with `Connection.get()` instead of `Connection.get_connection_from_secrets()`).
- **Secrets masker architecture:** The SDK masker (`airflow.sdk._shared.secrets_masker`) and core masker (`airflow._shared.secrets_masker`) are separate singletons. `conf.mask_secrets()` registers secrets with both. `reset_secrets_masker()` only resets the SDK masker.
- **Provider optional dependencies should fail lazily, not at module import time.** If an optional dependency is broken or unsupported on a new Python version, keep unrelated imports working by importing that dependency at the feature boundary and raising a specific optional-feature exception only when the feature is used.
- **For Helm `secretName` documentation, the source of truth is the chart templates, not just `values.yaml`.** Check `chart/templates/_helpers.yaml`, the matching `chart/templates/secrets/*.yaml`, and `chart/docs/production-guide.rst` to confirm the actual secret keys, default generated names, and fallback behavior before updating docs.

## Community tips (from Airflow welcome bot)

| Topic | What to do |
|--------|------------|
| **New feature / operator** | Add docstrings or docs; for operators see the [custom operator guide](https://github.com/apache/airflow/blob/main/airflow-core/docs/howto/custom-operator.rst) and consider an example DAG. |
| **Local testing** | Consider the [Breeze environment](https://github.com/apache/airflow/blob/main/dev/breeze/doc/README.rst) (Docker) for a full Airflow + integrations setup. Requires Docker Compose V2. |
| **Conduct** | Follow [ASF Code of Conduct](https://www.apache.org/foundation/policies/conduct) in PRs, mailing list, and Slack. |
| **Coding style** | Read [Airflow coding style and best practices](https://github.com/apache/airflow/blob/main/contributing-docs/05_pull_requests.rst#coding-style-and-best-practices). |
| **Help** | Mailing list: [dev@airflow.apache.org](mailto:dev@airflow.apache.org); Slack: [s.apache.org/airflow-slack](https://s.apache.org/airflow-slack). |

## Other Apache projects tracked in JIRA

- **Apache projects tracked in JIRA (Spark, Hadoop, HDFS, etc.):** In the PR description, include the contributor's **JIRA id for credit** (e.g. `**JIRA assignee for credit:** {{you.github}}`). Issues are tracked in JIRA; committers use this to assign the JIRA to the contributor when the PR is merged.
