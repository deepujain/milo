# Inspect AI detailed lessons

Moved from the project adapter. Each section names when to read it.

## Issue ownership and deferred evidence

Read when an issue has a closed peer PR, a handoff discussion, or a `deferred` label.

- Verify peer claims against both live PR state and the final issue/PR
  discussion. A closed PR does not release an issue when a maintainer has
  requested a replacement or the original author has handed it to another
  contributor. Preserve that ownership until it is explicitly released or a
  maintainer confirms reassignment; elapsed time or a missing replacement PR
  alone is insufficient. Before publication, refresh the replacement search
  and handoff discussion. Evidence: [#5539](https://github.com/UKGovernmentBEIS/inspect_ai/pull/5539)
  was closed as a duplicate of #5570 because the maintainer had already asked
  for a replacement of #4782, despite #4782 being closed when work began.
- Deferred evidence: #4193 carried both `accepted` and `deferred` (deferred by
  ransomr 2026-09-17); the maintainer had parked the demand.

## Hot areas and style calibration

Read when choosing a subsystem or calibrating PR style.

Current open PR overlap has been heavy around model events/providers, `_view` OpenAPI/schema/frontend, `tests/conftest.py`, extension tests, S3 log writing, scorer metrics, dataset sources, docs/evals generation, and sandbox/local tools. Treat these as hot areas: search open PRs and changed files before editing them.

When calibrating contribution style, also scan recent merged PRs from other contributors. Extract reusable patterns only: PR descriptions that state current behavior, new behavior, compatibility, design choices, and validation; file-level conventions such as changelog entries, generated viewer assets, or sandbox tool version bumps; and review comments that reveal reviewer preferences. Do not copy empty maintainer-only templates or tool-generated footers.

Good targets include provider request/argument precedence, CLI type or option mismatches, scorer/log observability fixes, retry/recovery edge cases, docs gaps tied to existing APIs, and narrowly scoped test stability fixes.

## Implementation by area

Read when touching persistence, larger refactors, `_view`, ts-mono, sandbox fallback, or sandbox tools.

- For persistence or filesystem fixes, use atomic writes, cleanup-on-exception, bounded growth, and recovery from corrupt optional state where practical.
- For larger internal refactors, split mechanical extraction from behavior changes when possible and call out stacked-base or dependency context in the PR body.
- If touching `_view`, regenerate schema/types and build/check the frontend output. CI will fail if `inspect-openapi.json`, generated types, or `src/inspect_ai/_view/dist` are stale.
- For viewer source fixes that live in `src/inspect_ai/_view/ts-mono`, open and maintain the ts-mono PR first. Do not open an Inspect AI submodule/dist bump that points at an unmerged ts-mono commit unless a maintainer explicitly asks for pre-merge staging; wait for the ts-mono commit to land on main, or let maintainers open the Inspect AI bump.
- For sandbox fallback fixes, preserve loud provider-level errors unless maintainers ask otherwise. Do not turn sandbox capability limits, such as unsupported `user=` exec, into quiet tool-output feedback. In the PR body, state whether rootless behavior, user switching, tool visibility, and injectable-versioning are changed or intentionally left unchanged.
- If touching sandbox tools or injectable support, check whether `src/inspect_ai/tool/_sandbox_tools_utils/sandbox_tools_version.txt` must be bumped and run the relevant slow tool tests when practical. Put `_sandbox_tools_utils` regression tests under `tests/tools/sandbox_tools_utils/`, and prefer outcome assertions over exact ordered sandbox `exec()` call sequences unless the sequence itself is the contract.

## Validation by area

Read when validating docs, CLI, provider, scorer/log, viewer, ts-mono, ACP/TUI, or sandbox-tool changes.

- Docs: render or at least inspect the affected Quarto page and generated data path. For docs examples, verify imports and snippets where practical.
- CLI: run the exact `inspect ...` command or `--help` path affected by the issue.
- Model/provider: test request construction, parsing, header merging, default/fallback precedence, and opt-out behavior without requiring secrets; include provider-specific tests.
- Scorer/log/recovery: test observability fields, event/sample reconstruction, retry carry-forward, legacy log compatibility, and dataframe/export behavior when schema changes.
- Viewer: run `python src/inspect_ai/_view/schema.py`, build/check `src/inspect_ai/_view/ts-mono`, and include changed `inspect-openapi.json`, generated types/submodule updates, and `src/inspect_ai/_view/dist` when frontend output can change.
- For ts-mono viewer PR maintenance, rerun `pnpm install --frozen-lockfile` after fetching or rebasing over dependency updates before trusting typecheck or lint failures; stale dependencies can produce false markdown/typescript errors.
- ACP/TUI/interactivity: add unit tests plus E2E-style tests for protocol/session routing and textual widgets when UI state or live agent behavior changes.
- Sandbox tools: bump `sandbox_tools_version.txt` when injectable code changes and run `uv run pytest --runslow -m slow tests/tools/ -x` or the narrower sandbox-tool tests when the local environment can support it.

## Concurrent and formatting test pitfalls

Read when running more than one PR test suite at once, or before pushing Python changes.

Give each concurrent PR test process its own short, existing `TMPDIR` (for example under `/tmp`, to stay within Unix socket path limits): the disk-store cleanup test scans that directory for `.pkl` files, and the scanner-resume test shares a fixed marker there. Run pytest invocations serially within one virtual environment, including focused retries; `pytest_sessionfinish` uninstalls `inspect_package`, which can invalidate another running suite. Wait for the full run to exit before retrying its failures. These boundaries are defined in upstream [disk-store tests](https://github.com/UKGovernmentBEIS/inspect_ai/blob/main/tests/test_disk_sample_store.py), [scanner tests](https://github.com/UKGovernmentBEIS/inspect_ai/blob/main/tests/test_eval_set_scanner.py), and [session cleanup](https://github.com/UKGovernmentBEIS/inspect_ai/blob/main/tests/conftest.py).

Formatting evidence: #5181 (2026-09-02) failed `pre-commit` and `ruff` on formatting-only drift (missing blank lines before new test functions).

## PR description by change type

Read when writing the body for docs-only, bug-fix, provider, viewer, sandbox-tool, or sandbox self-check PRs, or when the template seems a poor fit.

A concise custom structure is also acceptable when it is clearer than the template: Summary, Background/root cause, Changes, Design choices, Breaking changes, and Validation. This is useful for sandbox-tool, recovery, or larger feature work where reviewers need the failure mechanism and tradeoffs.

Template history: the upstream template as of 2026-09-22 was revised by d10f6be69 (#5520, "Make PR validation show evidence beyond CI").

- For docs-only PRs, describe the implementation/API checks used to verify the examples instead of pretending there is a new runtime test.
- For bug fixes, include a targeted regression test when practical and say whether it fails on `main` if you verified that.
- For provider changes, validate request construction/parsing without secrets where possible, and mention any live or optional-provider tests separately.
- For viewer changes, mention schema/type regeneration and `pnpm --filter inspect build`/dist validation when applicable.
- For sandbox-tool changes, mention the version bump gate and slow tool tests when applicable.
- For sandbox self-check changes (`src/inspect_ai/util/_sandbox/self_check.py`
  or `tests/tools/test_sandbox_docker_and_local.py`), expect
  `slow-tool-tests-dev` when CI selects `tests/tools/`. Poll it to terminal
  state. Treat the self-check as a downstream provider conformance contract:
  do not tighten it until the linked issue is `accepted`, the intended
  provider-side behavior is settled, and affected provider maintainers can
  validate it. Do not mask a real product bug with a strict xfail, especially
  one tied to an unpinned platform image; fix the provider first, then make
  the conformance check enforce the fixed behavior without an xfail.

## Shepherding edge cases

Read when a push is refused, a draft or batch is closed by maintainers, a rerun is refused, `submodule-on-main` fails, or review comments need triage.

- When the push credential is an OAuth token without the `workflow` scope,
  a force-push after a rebase can be refused for touching
  `.github/workflows/*` even when none of the PR's own commits do: the ref
  update's tree delta includes upstream workflow changes pulled in by the
  new base (e.g. `docker.yml` via the actionlint-fixes commit). Keep the
  repaired branch local, record the exact push command, and name the
  credential owner as the blocker instead of retrying the push.
- If a maintainer says draft PRs are not reviewed, convert only genuinely review-ready, policy-compliant PRs to ready-for-review. Otherwise leave them closed/local and prepare the accepted-issue path first.
- If an accepted issue came from a maintainer-closed draft PR and GitHub refuses to reopen it, recreate a ready-for-review PR from a fresh rebased branch rather than fighting the closed PR.
- If maintainers close a batch for policy reasons, do not reopen by default. Classify it as policy-blocked, record linked issue state and any replacement PRs, then select at most 4 issues to pursue through the accepted-issue path.
- Build and Build Log Viewer gates: ruff, mypy, pre-commit, package inspection, Python 3.10/3.11 tests, schema/type checks, submodule-on-main, and dist validation.
- Treat `submodule-on-main` as a blocker for Inspect AI viewer bump PRs, not as a standing expected failure. If it fails because the ts-mono source PR is unmerged, keep the source PR moving and wait for the merged commit before reopening or recreating the Inspect AI bump.
- If GitHub refuses to rerun failed jobs because the account lacks admin rights, and the failure is clearly unrelated or flaky after log inspection, refresh CI with a content-preserving `git commit --amend --no-edit` plus `git push --force-with-lease` rather than adding a throwaway commit. State the failed test and why no code change was made.
- Recent merged PRs often had little public discussion, but actionable inline comments focused on small correctness/style details such as temp-file cleanup, exception safety, and keeping docstrings/descriptions intact.
- Prefer applying reviewer suggestions directly when they are low-risk, then add a follow-up commit with the exact validation rerun. If a maintainer says they will make minor changes before merge, still keep the branch green and avoid further churn.

## Async and file-path patterns

Read when writing async tests or file-path code (restated from upstream `CLAUDE.md`).

- Async tests run under anyio's asyncio and trio backends. Do not use `@pytest.mark.asyncio`; use `anyio.sleep`, `anyio.Event`, and `inspect_ai._util._async.tg_collect()` rather than raw asyncio helpers unless the local pattern says otherwise.
- File-path code must support `s3://`, `file://`, and plain local paths; use `filesystem()` and `local_path()` from `inspect_ai._util.file`.

## Mirroring CI with uv

Read when setting up a fresh checkout or when local results diverge from CI.

CI uses `uv` even though the contributor guide also documents `pip install -e ".[dev]"`. To mirror CI more closely in a fresh checkout, use:

```bash
uv venv
uv pip install .[dev]
uv run pytest tests/path/to/test_file.py::test_name -v
```
