---
name: aiq-pr-contribution
description: Contribute focused, merge-ready pull requests to NVIDIA-AI-Blueprints/aiq and shepherd existing AIQ PRs through DCO, copy-pr-bot CI, CodeRabbit, code-owner review, and merge. Use when Codex needs to pick or implement an AIQ issue, change AIQ agents, sources, configs, prompts, MCP, UI, docs, deployment, or CI, prepare an AIQ PR, fix AIQ CI or review feedback, sweep AIQ PRs, or analyze recent merged AIQ contribution practices.
---

# AIQ PR Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Apply the shared OSS quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override it when they conflict.
Every AIQ `train` includes Repair, Learn, and Launch and must use the
shared [sweep output contract](../../references/sweep-output-contract.md).

Use this recipe for [NVIDIA-AI-Blueprints/aiq](https://github.com/NVIDIA-AI-Blueprints/aiq),
the NVIDIA AI-Q Blueprint built on NeMo Agent Toolkit (NAT). Keep changes
focused, evidence-backed, DCO-signed, and consistent across code, configuration,
documentation, and shipped examples.

## Project facts

- Local checkout: `/Users/dejain/nvidia/oss/aiq`
- Upstream: `NVIDIA-AI-Blueprints/aiq`
- Fork owner: `deepujain`
- Default contribution base: `develop`
- Python: 3.11-3.13, managed with `uv`
- UI: Node.js 22+, npm, Next.js/React/TypeScript
- MCP: independent uv project and lockfile under `mcp/`

## PR readiness categories

Use these ordered categories before the shared universal status rows, refreshed
against live workflows and contribution policy:

1. **Contribution policy**: DCO, Branch Checker, target branch and required template.
2. **Backend CI**: AIQ CI Python checks, tests, builds and documentation validation.
3. **UI CI**: AIQ UI CI lint, type checks, tests and build; mark N/A when out of scope.
4. **Skills evaluation**: Skills Eval and Request NVSkills CI when applicable.
5. **Automated review**: CodeRabbit findings, replies and current-head disposition.
6. **Runner authorization**: maintainer or vetter approval and copy-pr-bot mirror.
   A missing mirror is approval-gated, not a successful build.

## Load authoritative context

Before editing, read the current versions of:

1. `AGENTS.md` and any nearer `AGENTS.md` governing touched paths.
2. `CONTRIBUTING.md` and `.github/pull_request_template.md`.
3. The relevant maintainer skill under `.agents/skills/`:
   `aiq-add-data-source`, `aiq-add-tool`, `aiq-configure-workflow`,
   `aiq-customize-prompts-models`, `aiq-maintain-ci`, `aiq-release-qa`, or
   `aiq-prepare-pr`.
4. Current source-of-truth files: nearby code/tests, `pyproject.toml`, the
   relevant package manifest, workflow, config, or canonical docs page.

## Required live reconnaissance

Run before selecting new work or sweeping existing PRs. For a candidate issue,
read its full timeline and search overlap by number, title terms, error text,
subsystem, and hot files:

```bash
gh auth status
gh issue list --repo NVIDIA-AI-Blueprints/aiq --state open --limit 100
gh pr list --repo NVIDIA-AI-Blueprints/aiq --state open --limit 100
gh pr list --repo NVIDIA-AI-Blueprints/aiq --author deepujain --state open
gh issue view <number> --repo NVIDIA-AI-Blueprints/aiq --comments
gh search prs --repo NVIDIA-AI-Blueprints/aiq '<number> in:title,body' --state open
gh search prs --repo NVIDIA-AI-Blueprints/aiq '<error text or subsystem>' --state open
```

Before implementing, scan the latest 20 merged PRs, separating RAPIDS
forward-merges from substantive contributor PRs, to calibrate branch policy,
validation, reviewer preferences, and file locations. Refresh the dated
baseline and commands in
[references/recent-merged-prs.md](references/recent-merged-prs.md).

## Select work

Prefer:

- A confirmed bug or small enhancement with concrete acceptance criteria.
- One subsystem with a focused regression test or realistic smoke path.
- Config/docs parity fixes backed by a stable source of truth.
- Source/tool packages that follow an existing NAT registration pattern.
- Reliability, citation, state-transition, auth-boundary, or missing-secret
  fixes whose negative and recovery paths can be tested locally.

Avoid or seek design alignment first for:

- Public API, architecture, auth, deployment, or contributor-workflow redesigns.
- Broad model/profile migrations spanning many configs and docs unless explicitly
  approved and protected by repository-wide consistency tests.
- Work already covered by an active PR or newer `develop` change.
- Changes requiring private infrastructure, secrets, or hardware unavailable for
  meaningful proof.
- Direct `release/*` work unless a maintainer requests an exact backport.

## Sync and branch before editing

Preserve unrelated user work. Inspect status, branch, and remotes first, ensure
`upstream` points to `NVIDIA-AI-Blueprints/aiq` and `origin` points to
`deepujain/aiq`, then branch from current `upstream/develop`:

```bash
cd /Users/dejain/nvidia/oss/aiq
git status --short
git branch --show-current
git remote -v
git fetch upstream
git switch develop
git pull --ff-only upstream develop
git switch -c fix/NNNN-short-description
```

Do not edit before the topic branch exists. If the checkout is dirty, preserve
only the relevant paths; never overwrite unrelated changes.

## Implement

- Make the smallest coherent change. Do not reformat or refactor unrelated code.
- Add tests for behavior changes; assert stable behavior and contracts instead
  of exact prompt prose.
- Update canonical docs under `docs/source/` when behavior, configuration, or
  workflows change. Keep README, notebooks, examples, configs, skills, and
  runtime defaults consistent when they describe the same contract.
- Never commit secrets, private endpoints, customer data, internal logs,
  `deploy/.env`, or generated local artifacts.

Before editing backend agents/API, `sources/*`, configs/prompts/models, `mcp/`,
UI, or deployment/docs/CI, read that surface's rules and the merged-PR lessons
in [references/implementation-by-surface.md](references/implementation-by-surface.md).

## Validate with an evidence ladder

Run the narrowest proof first, then adjacent checks, then broader gates when the
change crosses shared boundaries.

```bash
# Backend or source package
uv sync --group dev
uv run pytest <focused test paths> -v
uv run ruff check <changed paths>
uv run ruff format --check <changed paths>

# Shared backend changes
uv run ruff check .
uv run ruff format --check .
uv run pytest

# Docs, config, and final diff
uv run --extra docs make -C docs html
nat validate --config_file <changed config>
uv run pre-commit run --files <changed files>
git diff --check
```

MCP and UI changes also run the commands in their
[surface sections](references/implementation-by-surface.md#mcp). Also run the exact runtime, Docker, Helm, API, CLI, eval, or browser smoke that
proves the reported behavior. Record commands, outcomes, pass counts, warnings,
and untested limits. Do not call a mocked argv test proof that the real external
tool accepts the invocation.

## Commit and PR hygiene

Use the user's exact identity and sign off every commit:

```bash
git -c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" \
  commit -s --author="Deepak Jain <deepujain@gmail.com>" \
  -m 'fix(scope): concise summary'
```

Verify every commit in the PR range has the correct author and sign-off. Do not
commit local PR-body files. Publish only when the user has authorized it; use
`--force-with-lease` after an authorized history rewrite.

Target `develop` unless a maintainer explicitly requested a release branch.
Launch the repository PR template exactly:

- `Overview`: problem, root cause, solution, and intentional non-goals.
- `DCO sign-off for the squash commit`: replace the placeholder with
  `Signed-off-by: Deepak Jain <deepujain@gmail.com>` including angle brackets.
- `Validation`: exact commands and observed results, plus honest limitations.
- Checklist: mark only claims actually satisfied.
- `Where should reviewers start?`: name the key file/test/design decision.
- `Related Issues`: use `Fixes` only when the whole issue is resolved; otherwise
  use `Relates to`.

AIQ CI does not behave like ordinary push-triggered PR CI. A maintainer or
configured vetter comments `/ok to test`; copy-pr-bot mirrors the head to
`pull-request/<number>`, and required workflows run there. `/nvskills-ci` is
restricted to repository owners, organization members, and collaborators.
Maintainers use `/merge` only after checks, code-owner review, branch policy,
and review-thread requirements pass.

## Shepherd an existing PR

When given a PR URL or asked to `sweep`, update that PR rather than opening a
replacement:

1. Read metadata, base/head, commits, files, labels, checks, reviews, top-level
   comments, and inline comments. Separate human, CodeRabbit, and bot feedback.
   Confirm the intended current base and no superseding overlap.
2. Fix every current actionable finding with the smallest change. Explain a
   false positive or deliberate backport non-goal with evidence instead of
   expanding scope. CodeRabbit findings are reviewed, fixed, or answered with
   evidence. A green status alone does not mean inline review threads are resolved.
3. Rerun focused and adjacent validation. Rebase only when needed and reverify
   every DCO trailer afterward.
4. Push only with authorization, then reread the mirrored CI and reviews on the
   current head. Do not call the PR ready while `/ok to test`, code-owner review,
   a required check, or a review thread is pending.
5. Leave a short factual comment mapping fixes to commits/tests when useful.

Reconcile departed PRs as in
[contribution-queues.md](../../references/contribution-queues.md); record only
reusable lessons per [continuous-learning.md](../../references/continuous-learning.md).

## Trigger phrases

- `sweep` when the active repository context is AIQ.
- `Pick the next AIQ issue and follow the full contribution recipe.`
- `Prepare this AIQ change for PR.`
- `Fix or update this AIQ PR: <url>`
