---
name: hermes-agent-pr-contribution
description: >-
  Contribute PRs to NousResearch/hermes-agent. Pick focused issues, implement
  and validate changes across the Python agent core, gateway, skills, docs,
  TUI, or web surfaces, and shepherd PRs through CI/review feedback. Use when
  the user wants to contribute to Hermes Agent, sweep open Hermes Agent PRs,
  fix Hermes CI/review feedback, or uses the one-word trigger "sweep" when the
  active repo/thread context identifies Hermes Agent.
---

# Hermes Agent PR Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

Use this recipe for [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent), the self-improving AI agent with a Python core, messaging gateway, bundled skills, optional skills, an Ink-based TUI, and a React dashboard/docs site.

## Project facts

- Local checkout: `/Users/dejain/nvidia/oss/hermes-agent`
- Upstream repo: `NousResearch/hermes-agent`
- Default branch: `main`
- Fork/head owner: `deepujain`
- License: MIT
- Python: 3.11+
- Node: 20+ for root browser tooling, `ui-tui/`, `web/`, and `website/`
- Main contributor docs: `README.md`, `CONTRIBUTING.md`, `AGENTS.md`
- Preferred setup: `./setup-hermes.sh` or `uv venv .venv --python 3.11 && uv pip install -e ".[all,dev]"`
- Preferred Python test runner: `scripts/run_tests.sh`, never plain `pytest` unless the wrapper cannot be used
- Important CI: `tests.yml`, `lint.yml`, `uv-lockfile-check.yml`, `docs-site-checks.yml`, `skills-index.yml`, `supply-chain-audit.yml`, `contributor-check.yml`

## PR readiness categories

Use these ordered categories before the shared universal status rows, checking
the live conditional workflow selection for each revision:

1. **CI**: selected Python/OS tests, lint/ty, JS/TS, Rust, E2E, docs,
   attribution, lockfiles, supply-chain and policy jobs in `ci.yaml`.
2. **Docker Build, Test, and Publish**: selected Docker build/test gates;
   publication jobs that do not apply to forks remain N/A.
3. **Nix flake check**: selected Nix checks.
4. **Local runtime validation**: repository-native changed-boundary and
   neighboring suites, with exact environment limitations.
5. **Review evaluators**: automated review findings, evaluated revision,
   addressed or unresolved disposition, and missing fresh evaluation.

Report `action_required` as maintainer workflow approval, not a passing check.
Local tests cannot replace these hosted gates.

## Shared guardrails

- **Read project guidance first.** Before code changes, inspect `AGENTS.md` and the local docs for the touched subsystem. Hermes has many repo-specific traps around tests, Windows compatibility, skill standards, plugin boundaries, profile-aware paths, and dependency pinning.
- **Keep PRs focused.** One bug, feature, docs gap, skill polish, or CI fix per PR. Avoid opportunistic refactors in huge files like `run_agent.py`, `cli.py`, `model_tools.py`, or gateway adapters.
- **Prefer extension points over core changes.** Most new capabilities should be skills or plugins, not built-in tools. Core tool changes must register in `tools/registry.py` patterns and be exposed through `toolsets.py`.
- **Treat cross-platform behavior as core product behavior.** Hermes supports Linux, macOS, WSL2, and native Windows. Process, path, encoding, PTY, installer, and terminal changes need Windows-aware review and often `scripts/check-windows-footguns.py`.
- **Do not trust code reading alone.** Runtime-, installer-, messaging-, gateway-, terminal-, model-provider-, skill-loading-, or dashboard/TUI-sensitive changes need focused execution evidence.
- **No private provenance in public artifacts.** PR titles, bodies, branch names, comments, and commits should be normal maintainer-facing text with no agent/tool attribution labels.
- **Fresh, small, proven.** Maintainers merge current-main work with small reviewable scope and concrete behavior evidence; stale, broad, or no-diff PRs get closed. Read [references/lessons.md](references/lessons.md) (merge-probability lessons) before choosing scope for a new PR or salvage.

## Required live reconnaissance

Before picking an issue or updating an existing PR, refresh the live repo state with `gh` when authenticated:

```bash
gh auth status
gh issue list --repo NousResearch/hermes-agent --state open --limit 100
gh pr list --repo NousResearch/hermes-agent --state open --limit 100
gh pr list --repo NousResearch/hermes-agent --state merged --limit 30
gh pr list --repo NousResearch/hermes-agent --author deepujain --state open
```

For the user's open PRs, also inspect review visibility and workflow state before assuming a maintainer has seen them:

```bash
gh pr view <number> --repo NousResearch/hermes-agent \
  --json number,title,author,authorAssociation,mergeable,reviewRequests,assignees,statusCheckRollup,updatedAt,viewerPermission
```

If `gh pr list` reports `mergeStateStatus: UNKNOWN`, do not treat the queue as unchanged. Run per-PR `gh pr view` calls for the user's open PRs and use those direct results to decide whether a branch is `DIRTY`/conflicting, merely `BLOCKED` on review/policy, or ready for CI/review follow-up.

If a PR has no reviews, no requested reviewers, no assignees, or an empty check rollup, treat that as actionable; external-contributor workflow runs may need maintainer approval. When review is quiet for more than seven days, follow the review-path recovery steps in [references/lessons.md](references/lessons.md); send at most one unanswered nudge per PR unless its state changes.

Before starting a new batch, check the user's open Hermes PR queue. If there are 5 or more open PRs with no maintainer activity, no CI, or no review, pause new implementation work. First improve the review path: refresh stale/conflicting branches, update one maintainer-facing status comment per PR, and wait for signal. Do not open another large batch just because there are more issues available.

Search for overlap before committing to work. Use `--state all`, not only open PRs, because many Hermes changes are salvaged, superseded, or closed after main changes:

```bash
gh search prs --repo NousResearch/hermes-agent '<issue-number> OR <issue title keywords>' --state all
gh search prs --repo NousResearch/hermes-agent '<subsystem keyword or error text>' --state all
gh search prs --repo NousResearch/hermes-agent '<provider, protocol, tool, config key, or path>' --state all
gh issue list --repo NousResearch/hermes-agent --state all --search '<issue title or error keywords>' --limit 50
```

For a new contribution, study recent merged PRs in the same area with the commands in [references/lessons.md](references/lessons.md) (studying recent merged PRs).

Inspect `AGENTS.md`, `CONTRIBUTING.md`, `pyproject.toml`, and the relevant workflow under `.github/workflows/` before choosing validation. For skill PRs, also read the skill authoring section in `AGENTS.md`; for frontend changes, read the local `package.json` in `ui-tui/`, `web/`, or `website/`.

## Pick an issue

0. Gate batch size by review throughput. If the previous batch is not getting CI or maintainer review, do not pick the next 10 as implementation targets. At most shortlist candidates; resume coding only after maintainer signal, workflow approval, or a smaller explicit strategy shift.
1. Prefer bugs, cross-platform compatibility, security hardening, robustness, and well-scoped docs/skill fixes.
2. Read the issue body, comments, linked PRs, and current code path before selecting it.
3. Skip issues that already have an active PR unless the user asks to work on that PR.
4. Avoid areas already touched by the user's open PRs unless the task is to update that exact PR.
5. Prefer issues whose success can be proven with a focused test, smoke command, installer check, messaging/gateway simulation, UI build, or docs build.
6. For new tools, memory providers, model providers, or large architecture changes, confirm the repo's current contribution boundary first. Hermes usually wants new capabilities as skills or standalone plugins.
7. Avoid broad drive-by changes such as full localization rewrites, global formatting churn, speculative architecture docs, or multi-subsystem feature bundles unless maintainers have explicitly asked for that scope.
8. If a closed PR already solved most of the issue, consider whether the highest-value move is a small current-main salvage or follow-up rather than a brand-new competing implementation.
9. Prefer issues with an obvious root-cause story and a regression-test shape. Recent merges favor fixes that can show "bad state before, preserved behavior after" in one subsystem.
10. Be cautious with changes touching credentials, token pools, encrypted reasoning, gateway logging, Docker boot env, platform defaults, or shell execution. These can merge, but only with source-to-sink analysis, secret-safe logging, and targeted compatibility tests.

## Sync and branch before editing

Run `git status`, `git branch`, and `git remote -v` before changing branches. If the local checkout has uncommitted work, preserve it instead of overwriting it. If `upstream` is missing and `origin` is the user's fork, add `git@github.com:NousResearch/hermes-agent.git` as `upstream`.

Create the branch from current upstream `main` before editing:

```bash
cd /Users/dejain/nvidia/oss/hermes-agent
git fetch upstream
git switch main
git pull --ff-only upstream main
git switch -c fix/NNNN-short-description
```

If the checkout uses `origin` as the canonical upstream, use `git fetch origin` and `git pull --ff-only origin main` instead.

When repairing an existing PR in a temporary worktree, check `git status`
before rebasing. If checkout filters dirty only a `contributors/emails/*`
marker, restore it or mark it assume-unchanged inside the temporary worktree;
never include that marker in the PR repair commit.

Before opening a PR, confirm the branch is non-empty and scoped with `git status --short`, `git diff --stat main...HEAD`, and `git log --oneline main..HEAD` (or against `upstream/main`/`origin/main` when `main` is not the local upstream baseline).

## Implement narrowly

- Follow `AGENTS.md` subsystem guidance. It is the canonical map for entry points and gotchas.
- For Python core changes, prefer existing helpers and profile-aware path utilities such as `get_hermes_home()` and `display_hermes_home()`.
- For config changes, update `hermes_cli/config.py`; do not use `.env` for non-secret settings. Only bump config version when a migration is needed.
- For gateway work, respect the dual message guards in `gateway/platforms/base.py` and `gateway/run.py`; approval/control commands must bypass both when an agent is blocked.
- For tools, register via `tools/registry.py` patterns and expose the tool in `toolsets.py`; handlers must return strings, often JSON.
- For skills, keep `SKILL.md` frontmatter and body aligned with the hardline skill standards. New or modernized skills usually need `tests/skills/test_<skill>_skill.py`.
- For dependencies, keep core deps small and intentional. Exact pins are used in current `pyproject.toml`; if a dependency changes, regenerate `uv.lock` with `uv lock`.
- For installers, update both `scripts/install.sh` and `scripts/install.ps1` when behavior must stay equivalent across Unix and native Windows.
- For security, auth, network, provider, config, or gateway behavior, trace the data flow from every input source to every consuming call site. Add tests for malformed, legacy, profile-aware, and environment-override cases where relevant.
- For code moved from an old or rejected PR, re-check all touched paths against current `main`; main may already contain partial fixes, renamed helpers, or better abstraction points.
- For config surfaces, Docker/s6-overlay, dashboard chat pane, compression/memory/search, SQLite/state DB, auth/provider state, or gateway defaults, read the subsystem implementation notes in [references/lessons.md](references/lessons.md) first.

## Validate by area

Start with the narrowest command that proves the bug or requested behavior, then widen based on touched files. For the area-to-key-files map, see the area quick reference in [references/lessons.md](references/lessons.md).

Validation evidence for PRs should be specific enough that a maintainer can trust it without rerunning everything immediately. Include command names, pass counts when available, manual/E2E smoke details for runtime behavior, and a short note for any command that could not be run. After a conflicted rebase, or for state, SQLite, performance, or prompt-size changes, follow the local evidence patterns in [references/lessons.md](references/lessons.md).

- Include a manual repro/smoke for Docker, installer, TUI, gateway, browser, platform, or model-provider behavior.
- If a file type triggers specialized CI, run the matching local check where practical: shellcheck/hadolint for Docker, docs build for `website/**`, generated docs scripts for skills, `uv lock --check` for dependency changes.
- After pushing, verify CI: ruff enforcement, ruff + ty diff, Windows footguns, CodeQL/GHAS, E2E, Nix, Docker build, test shards, supply-chain, attribution, and common-ancestor.

### Python core, CLI, gateway, tools, plugins

```bash
cd /Users/dejain/nvidia/oss/hermes-agent
scripts/run_tests.sh tests/path/to/test_file.py::test_name
scripts/run_tests.sh tests/path/or/directory/
scripts/check-windows-footguns.py --all
uv tool run ruff check .
uv tool run ty check
```

Use `scripts/run_tests.sh` for Python tests. It enforces CI-like hermetic behavior, clears API keys, sets UTC/C.UTF-8, and uses subprocess isolation. If the wrapper cannot be used, activate the venv and say why the fallback was used. For full confidence run `scripts/run_tests.sh` with no arguments; if it has unrelated or environment-specific failures, record the exact failures and keep focused passing evidence for the changed area.

### Dependency or lockfile changes

Run `uv lock` then `uv lock --check`. Commit `uv.lock` whenever `pyproject.toml` changes and the lockfile changes. If CI fails `uv lock --check` after a branch falls behind `main`, rebase and regenerate.

### TUI

In `ui-tui/`: `npm ci`, `npm run type-check`, `npm run lint`, `npm test`, `npm run build`. For user-visible TUI behavior, run a local `hermes --tui` or focused JSON-RPC/TUI smoke when practical.

### Dashboard web app

In `web/`: `npm ci`, `npm run lint`, `npm run build`. Use a browser smoke or screenshot when UI layout or interaction changes.

### Documentation site and generated skill docs

From the repo root run `python3 website/scripts/extract-skills.py` and `python3 website/scripts/generate-skill-docs.py`, then in `website/`: `npm ci`, `npm run lint:diagrams`, `npm run build`. For skill-index changes, run `python scripts/build_skills_index.py` only when the task truly affects the index and network/auth prerequisites are available.

### Installers and shell bridges

Run `bash -n scripts/install.sh` and `pwsh -NoProfile -Command '$null = [scriptblock]::Create((Get-Content -Raw scripts/install.ps1))'`. If PowerShell is unavailable locally, say so and still validate the Unix side. For real installer issues, run the documented install or update path in a disposable environment when practical.

## Commit

- Commit only files needed for the PR. Do not include local PR body scratch files.
- Use conventional commit messages such as `fix(cli): ...`, `feat(gateway): ...`, `docs: ...`, `test(skills): ...`, or `chore(deps): ...`.
- Use the correct author identity: `Deepak Jain <deepujain@gmail.com>`.

```bash
cd /Users/dejain/nvidia/oss/hermes-agent
git add <changed-files>
git -c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" \
  commit --no-verify --author="Deepak Jain <deepujain@gmail.com>" \
  -m 'fix(cli): short summary

Fixes #NNNN'
```

If Python files changed and `contributor-check.yml` flags a new email, add the required mapping to `scripts/release.py` only when appropriate for the contributor identity.

## Push and open the PR

Push to the user's fork with `git push --no-verify --set-upstream origin <branch>`. Prefer opening a draft PR while CI and review feedback settle:

```bash
cd /Users/dejain/nvidia/oss/hermes-agent
gh pr create \
  --repo NousResearch/hermes-agent \
  --base main \
  --head deepujain:<branch> \
  --draft \
  --title 'fix(scope): short summary (Fixes #NNNN)' \
  --body-file PR_NNNN_body.md
```

The PR body should include: root cause or product gap; what changed and why this layer is the right place; a short file/subsystem summary when more than one area changed; before/after behavior when useful, as a compact table for stateful, provider, search, compression, config, performance, or persistence changes; alternatives considered or intentionally avoided for non-trivial fixes; linked issue, if any; exact validation commands and outcomes; manual smoke evidence for UI, installer, gateway, platform, or model-provider behavior; platforms tested; security or compatibility impact when relevant; known unrelated failures or environment limitations; salvage or attribution notes when building on a closed, stale, or overlapping PR; conflict-resolution notes when current `main` changed the same area.

Flag intentional behavior changes plainly. For salvages or behavior-change prose, read the PR prose details in [references/lessons.md](references/lessons.md).

Review final PR prose and reviewer replies for concise, natural wording while preserving issue numbers, commands, evidence, and exact claims. Use the Pulsar `humanizer` skill at `library/skills/humanizer/SKILL.md` for this pass. It is a writing aid, not an upstream publication gate.

## Existing PR loop

When the user gives a Hermes Agent PR URL or asks to sweep open PRs, first
reconcile departed PRs per the shared
[contribution queue procedure](../../references/contribution-queues.md) and
[continuous learning](../../references/continuous-learning.md); include a
departed-PR table before the open-PR table whenever anything merged or closed
since the previous sweep. Then:

1. Read the PR metadata, files, comments, reviews, and checks.
2. Inspect bot and human feedback separately; distinguish actionable findings from stale or informational comments.
3. Treat visible PR state as an action queue, not a report. If the list view reports `UNKNOWN` merge state, run direct per-PR views first; if a PR is conflicting, stale, missing CI, or has actionable feedback, take the next safe action in the same turn.
4. Check out the PR branch rather than opening a replacement PR. If the main checkout is dirty, use a temporary git worktree so user changes are preserved.
5. Rebase onto current `main` when needed, preserving user changes. Resolve conflicts when the intended current-main behavior is clear; only stop when the conflict requires product judgment.
6. Re-run overlap search after rebasing; if main or another PR already solved the work, convert the effort into a narrow follow-up or explain that the PR is superseded.
7. Fix actionable comments and CI failures with the smallest scoped change.
8. Run focused validation and any area-specific checks above.
9. Read lint-diff, GHAS/CodeQL, and other bot comments before replying. Fix new ruff findings, avoid or justify new ty deltas, and audit any sensitive logging or security warning at the source.
10. Push the branch and leave a short PR comment summarizing what changed, what validation passed, and which bot/human comments were addressed.
11. If an open PR has had no human review or maintainer activity for more than seven days, or checks are empty after push, follow the review-path recovery steps in [references/lessons.md](references/lessons.md): request review if permitted, otherwise update one maintainer-facing status comment asking for workflow approval/review with current validation; no duplicate nudge unless mergeability, CI, validation, or maintainer context changed.
12. Re-check CI/review state after push; do not call the PR ready while fresh feedback is already visible and actionable.

If reviewer intent, product direction, credentials, destructive history, or private infrastructure blocks progress, report the blocker plainly with the next concrete ask.

Every Hermes sweep uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Identify
human reviewers, CodeRabbit, Greptile, and security bots separately in `Review
Comments`. Record durable rules in the canonical `Learn` phase row, not an
extra PR-table column.

## Learning

Every sweep runs the learning pass in
[continuous learning](../../references/continuous-learning.md), even when no PR
action is needed. Place Hermes lessons in the section they change (issue
selection, reconnaissance, validation, or PR prose) or in
[references/lessons.md](references/lessons.md). Read the sweep learning notes
there before classifying repeated blockers or transient GitHub states.

### Sweep replenishment and PR-count gateway

Run `launch` or `train` for repair and eligible new contributions. Plain `sweep`
is repair-only, whether invoked manually or by a scheduled task. Follow the
shared [contribution queue procedure](../../references/contribution-queues.md)
with these Hermes deltas:

- For scheduled CI/review heartbeats, do not start new issue work unless the
  heartbeat instructions explicitly ask for replenishment.
- Respect the Hermes queue gate: if there are **5 or more** open PRs with no
  maintainer activity, no CI, or no review, pause new implementation work and
  improve the review path first instead of refilling the queue.
- Otherwise pick **one** new well-scoped issue per manual Launch or Train using
  the Hermes issue-selection rules, and only when no existing PR has a safe
  pending action.
- Report the outcome explicitly: `opened new PR`, `issue selected, PR in
  progress`, or `replenishment skipped` with the exact blocker.

## Trigger phrases

- **"sweep"** (when the active repo/thread context identifies Hermes Agent.)
- **"Sweep my open Hermes Agent PRs/MRs."**
- **"Fix this existing Hermes Agent PR."**
