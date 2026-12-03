---
name: inspect-ai-pr-contribution
description: >-
  Find, claim, implement, validate, and shepherd focused GitHub PRs for
  UKGovernmentBEIS/inspect_ai. Use when the user wants to contribute to
  Inspect AI, work on inspect_ai issues, fix an Inspect AI PR, sweep Inspect
  AI review feedback or CI, shares the Inspect AI author PR-list URL
  https://github.com/UKGovernmentBEIS/inspect_ai/pulls/{{you.github}}, or mentions
  Inspect AI framework contribution work. Also use the one-word trigger
  "sweep" when the active repo/thread context identifies Inspect AI.
---

# Inspect AI PR Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.
Every Inspect AI `train` includes Repair, Learn, and Launch and must use
the shared [sweep output contract](../../references/sweep-output-contract.md).

Use this recipe for [UKGovernmentBEIS/inspect_ai](https://github.com/UKGovernmentBEIS/inspect_ai), the Inspect AI evaluation framework. Follow the upstream contributor guide closely: agree direction in an issue when required, claim accepted work, branch, code, run `make check`, run `make test`, then open a ready-for-review PR.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Starfighter common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Starfighter deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Starfighter command does not allow.

- **Implement and test:** `.agents/skills/slow-tests`
- **CI and repair:** `.agents/skills/ci-perf`

## Project facts

- Local checkout: `~/workspace/inspect_ai`
- Upstream repo: `UKGovernmentBEIS/inspect_ai`
- Default branch: `main`
- Fork/head owner: `{{you.github}}`
- Python: 3.10+
- Dev setup: `pip install -e ".[dev]"`
- Optional hooks: `make hooks`
- Full validation: `make check` and `make test`
- Docs: https://inspect.aisi.org.uk/
- CI: ruff, mypy, pytest, package build on Python 3.10 and 3.11
- Viewer/frontend CI: `src/inspect_ai/_view/ts-mono` pnpm build, generated schema/types, checked-in `dist`
- Sandbox-tools CI: special gates for `src/inspect_sandbox_tools`, `src/inspect_ai/tool/**`, and `sandbox_tools_version.txt`
- Current contribution policy: check `AGENTS.md`, `CONTRIBUTING.md`, and `.github/scripts/pr_gate.py` live. Qualified contributors are listed by account id; every other contributor needs an `accepted` issue before coding except trivial docs-only fixes. Upstream removed the former per-author open-PR cap because accepted issues now establish maintainer-approved demand; the Starfighter queue target in [queue policy](references/queue-policy.md) is an independent local target, not an upstream maximum. Draft PRs are not reviewed, and unrequested core functionality should become an extension unless maintainers accept it for core.

## PR readiness categories

Use these project-specific rows, in this order, before the universal readiness
rows in the canonical PR Repair matrix:

1. **Build** - pre-commit, Ruff format/lint, mypy, package inspection, and the
   Python 3.10/3.11 pytest matrix.
2. **Contribution policy** - accepted-issue or qualified-contributor gate,
   duplicate/deferred checks, PR-template and agent-review disclosure, changelog
   placement, and suppression-ledger approval when applicable.
3. **Embedded viewer** - schema/type generation, `submodule-on-main`, frontend
   build, and checked-in dist validation; use `N/A` when the PR cannot affect
   viewer or schema output.
4. **Sandbox and gated tests** - sandbox-tools versioning plus applicable slow,
   live-provider, flaky, and trio coverage from the repository slow-tests
   recipe; use `N/A` when the touched area does not require these gates.

## Required live reconnaissance

Before creating a new contribution or updating this skill, inspect the live repo state:

```bash
gh issue list --repo UKGovernmentBEIS/inspect_ai --state open --limit 100
gh pr list --repo UKGovernmentBEIS/inspect_ai --state open --limit 100
gh pr list --repo UKGovernmentBEIS/inspect_ai --author {{you.github}} --state open --limit 100 \
  --json number,title,url,headRefName,isDraft,mergeable,reviewDecision,statusCheckRollup,updatedAt
gh search prs --repo UKGovernmentBEIS/inspect_ai '<issue-number> in:title,body' --state open
gh search prs --repo UKGovernmentBEIS/inspect_ai '<subsystem keyword or error text>' --state open
```

Use the `--json` authored-PR query for open-PR sweeps before editing, and both
searches to check overlap for the issue and affected subsystem.

Treat [{{you.github}}'s Inspect AI PR list](https://github.com/UKGovernmentBEIS/inspect_ai/pulls/{{you.github}})
as the canonical starting point for "my Inspect AI PRs", open-PR sweeps, CI
maintenance, and review follow-up. When this URL is supplied, scope the task to
Inspect AI and inspect every open PR before deciding that no action is needed.

### Sweep replenishment

Reconcile departed PRs, replenish, and report per
[contribution queues](../../references/contribution-queues.md) and the sweep
output contract; record lessons per
[continuous learning](../../references/continuous-learning.md). Plain `sweep`
is repair-only; on every Launch or Train, evaluate open slots against the
contribution policy in Project facts even when nothing merged.

- Treat issues labeled `deferred` as ineligible replenishment candidates even
  when they also carry `accepted` (the maintainer has parked the demand). Do
  not treat them as qualified accepted work until the deferred marker is removed.
- A closed peer PR does not release its issue when a maintainer requested a
  replacement or the author handed it off; read
  [Issue ownership](references/lessons.md#issue-ownership-and-deferred-evidence)
  before claiming such an issue.

Also inspect current tooling files before deciding validation: `CONTRIBUTING.md`,
`AGENTS.md`, `.github/qualified.yml`, `CLAUDE.md`, `Makefile`, `pyproject.toml`,
`CHANGELOG.md`, `.github/workflows/build.yml`, plus
`.github/workflows/log_viewer.yml` when touching viewer or schema files and
`src/inspect_sandbox_tools/CLAUDE.md` when touching sandbox tools.

Read [Hot areas and style calibration](references/lessons.md#hot-areas-and-style-calibration) before editing a crowded subsystem or calibrating PR style.

## Contribution loop

1. **Pick and claim the issue.**
   - Determine contributor policy live: compare `gh api users/{{you.github}} --jq .id` with `.github/qualified.yml`. If the account is not listed, do not code or open a PR until the issue is labeled `accepted`, except for trivial docs-only fixes under the upstream size limit; prior merged PRs do not bypass this gate.
   - Prefer `good first issue` or clearly scoped bugs/docs gaps unless the user asks for a larger change. Treat `good first issue` as accepted, matching the upstream guide.
   - Before coding, re-evaluate value: require a demonstrated problem, reproduction, failing test, or maintainer-accepted direction. If the need is speculative, file or update an issue with evidence instead.
   - Prefer issues with a concrete failure mode, a narrow compatibility-preserving fix, and a regression test that can fail on the old behavior.
   - For new functionality in providers, tools, scorers, metrics, solvers, storage backends, or example evals, default to an extension package unless an accepted issue explicitly asks for an Inspect core change.
   - Comment on the issue to claim it before investing real implementation time, matching the project contributor guidance.
   - If there is no issue for the intended change, open or ask for an issue first unless the user explicitly says to proceed with a tiny docs/test-only fix.

2. **Sync before changing files.**

   ```bash
   cd ~/workspace/inspect_ai
   git fetch origin main && git switch main && git pull --ff-only origin main
   git switch -c issue-NN-short-topic
   ```

   If the local checkout is missing, clone upstream first and add the `{{you.github}}` fork remote before pushing.

3. **Implement narrowly.**
   - Follow `CONTRIBUTING.md`, `Makefile`, `pyproject.toml`, and nearby code patterns.
   - Main package code lives under `src/inspect_ai`; tests live under `tests`.
   - Read `CLAUDE.md` before coding. It requires strict typing, Google-style public API docstrings, context-rich errors, and repo-specific async/file-path patterns.
   - Read [Async and file-path patterns](references/lessons.md#async-and-file-path-patterns) when writing async tests or file-path code.
   - Public APIs, CLI behavior, solver/scorer/model interfaces, log formats, sandbox/tooling behavior, and docs examples need tests or explicit manual validation.
   - Keep compatibility in mind: Inspect AI is a framework used by downstream eval projects, so avoid broad behavior changes unless the issue calls for them.
   - For dependency-backed configuration precedence, verify conflicting, false-like, empty, and unset inputs against supported dependency versions; add focused tests that distinguish the precedence rules before publication.
   - Read [Implementation by area](references/lessons.md#implementation-by-area) when touching persistence, larger refactors, `_view`, ts-mono, sandbox fallback, or sandbox tools.
   - Add a concise `CHANGELOG.md` entry for user-facing fixes, provider changes, docs-visible features, CLI changes, viewer changes, and sandbox tool changes. Write changelog entries outcome-first: describe the user-visible behavior and affected tools/APIs, not the internal mechanism. Skip changelog only for pure tests/internal maintenance and say why in the PR body if it might be questioned.
   - Put new changelog entries under the first `## Unreleased` section. If a fresh upstream release removed that section, recreate `## Unreleased` at the top of `CHANGELOG.md` and move the PR's entry there before pushing; the `entries-under-unreleased` CI check fails otherwise.
   - Avoid private tool-generated references in code, commit messages, PR titles, PR bodies, comments, branch names, or any other GitHub-visible text.
   - Do not add any source-agent, tool-name, "generated by", automation, or bracketed provenance labels anywhere in contributor-facing artifacts.

4. **Validate the feature specifically.**
   - Run the focused regression and adjacent subsystem tests for shared paths.
     When practical, report fail-before/pass-after evidence in the PR body.
   - For wire-format or parser changes, round-trip production writer output
     through its reader and assert exact results on affected provider replay
     paths. Prove the regression test fails on the old behavior or, if the base
     already passes, with the relevant guard disabled locally.
   - For docs, CLI, provider, scorer/log, viewer, ts-mono, ACP/TUI, or sandbox-tool changes, read [Validation by area](references/lessons.md#validation-by-area).

5. **Run checks.**

   ```bash
   pytest tests/path/to/test_file.py::test_name -v
   make check
   make test
   ```

   Run `uv run ruff format --check` (or `ruff format` then commit) on touched Python
   files before pushing. CI's `pre-commit` and `ruff` jobs fail on formatting-only
   drift such as missing blank lines before new test functions.

   `make check` runs ruff and mypy. `make test` runs pytest. If the full suite is blocked by environment or unrelated failures, report the exact blocker and preserve focused feature evidence.

   Read [Concurrent and formatting test pitfalls](references/lessons.md#concurrent-and-formatting-test-pitfalls) before running more than one PR suite at once.

   CI uses `uv`; read [Mirroring CI with uv](references/lessons.md#mirroring-ci-with-uv) for a fresh checkout.

   Before validating changes to model providers, sandbox/tool code, agents, or async plumbing, read the live `.claude/skills/slow-tests/SKILL.md` and run the applicable gated classes (`slow`, live provider API, flaky, and/or trio). Plain `pytest` skips these classes, and PR CI does not run live provider tests. Report them in `### Slow tests` as the PR body shape below describes. Never count a skip as an executed test.

6. **Commit and push.**
   - Commit only files needed for this issue.
   - Use the author `{{you.name}} <{{you.email}}>`.
   - Use a clear maintainer-facing commit message, for example `fix: handle empty task list in CLI`.
   - Do not add generated or local-only artifacts unless the repo expects them.

7. **Open the PR.**

   ```bash
   gh pr create \
     --repo UKGovernmentBEIS/inspect_ai \
     --base main \
     --head {{you.github}}:issue-NN-short-topic
   ```

   Open a PR only when it is intended for review: linked to accepted work when required, locally validated, current with `main`, and within the configured Starfighter queue target unless the user changes it. Do not open draft PRs for work that should be reviewed; maintainers do not review draft PRs, and repeated draft rebases consume CI without advancing mergeability. If work is not ready, keep it local or in the fork without an upstream PR.

   Inspect AI requires contributor tooling disclosure in PR descriptions. If the user's public-text rule forbids naming or describing tooling, stop before opening the PR and ask for approved wording or do not open the PR. Never omit a required disclosure, invent a false disclosure, or publish private tool names against the user's instruction.

   Prefer the repository PR template, filled in with concrete maintainer-facing detail. Launch every template heading: lead with the user-facing problem and outcome, then compatibility and migration before validation. Do not leave template headings empty or invent extra template categories unless the upstream template changes.

   PR body shape (prefer the live `.github/pull_request_template.md` if it moves again):

   ```markdown
   ### Problem or current behavior

   ...

   ### Result or new behavior

   - ...

   ### Compatibility and migration

   No migration required. ...

   ### Validation

   Lead with evidence CI cannot provide: a before/after reproduction,
   another SDK or platform, or live tests. Give commands and results for
   non-gated local runs. Omit routine green CI, which is visible on the
   PR; report failures, discrepancies, and gaps instead. Do not repeat
   job lists or test-case inventories.

   If gated/slow tests were run, add a `### Slow tests` section after
   `### Validation` with one short bullet per run (test class/provider,
   version when relevant, exact command, and passed, failed, and skipped
   counts), ending with a "Not run" bullet naming each relevant class or
   provider not run and why (no API key, Docker daemon, model access, or
   local server). Give only the conclusion of these runs in
   `### Validation`.

   ### Agent review

   - <reviewer model/tool>, <fresh-context passes>, findings fixed or dismissed with brief reasons.

   Fixes #NN.
   ```

   Quality bar for titles and descriptions:
   - Use a short maintainer-facing title with Inspect AI's visible conventions, such as `fix: ...`, `feat: ...`, `docs: ...`, or `Provider: ...`.
   - Mention the changelog entry when the change is user-facing, or explicitly say "No changelog entry: test-only/internal-only" when that is the honest reason.
   - Read [PR description by change type](references/lessons.md#pr-description-by-change-type) for docs-only, bug-fix, provider, viewer, sandbox-tool, or sandbox self-check PRs, or for a custom structure.
   - When a PR includes agent-review disclosure, include the reviewer model,
     number of passes, and concrete findings (including zero findings). A bare
     tool name or generic claim of AI review is not useful review evidence.

8. **Shepherd the PR.**
   - If a sweep finds an otherwise healthy PR has become `CONFLICTING`/`DIRTY`,
     rebase it promptly on upstream `main`, preserve existing top-of-file
     changelog entries plus the PR's `## Unreleased` entry, rerun focused tests
     and `uv run make check`, force-push with lease, then re-check CI.
   - Do not keep closed, unaccepted, over-limit, or draft PRs alive with routine rebase churn. If a PR is not eligible for review, stop CI-triggering pushes and move the discussion back to the issue with concrete evidence.
   - Treat the Build and Build Log Viewer jobs in the readiness rows above as expected PR gates. Do not ignore a required failure just because unrelated deploy-style checks can fail outside the PR gate.
   - Read [Shepherding edge cases](references/lessons.md#shepherding-edge-cases) when a push is refused, a draft or batch is closed by maintainers, a rerun is refused, `submodule-on-main` fails, or review comments need triage.
   - If maintainer feedback changes the design direction, follow it instead of defending the first implementation.

## Issue selection preferences

Good Inspect AI contribution targets include small CLI bugs, docs corrections, model/provider integration fixes, scorer/solver behavior gaps, logging/viewer regressions, sandbox/tool edge cases, and narrowly scoped tests for existing behavior.

Avoid large API redesigns, new provider integrations requiring secrets, eval semantics that need maintainer product judgment, broad viewer/frontend churn without generated artifacts, and changes that could silently alter downstream evaluation results without a clear migration story.
