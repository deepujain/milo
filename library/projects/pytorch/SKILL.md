---
name: pytorch-pr-contribution
description: >-
  Contribute high-quality PRs/MRs to pytorch/pytorch. Pick actionable issues,
  implement fixes, prepare branches, commits, PR descriptions, labels, tests,
  and CI follow-up, or sweep existing PyTorch PRs through review, Dr. CI, HUD,
  PyTorchBot, EasyCLA, ghstack, and release-note feedback. Use when the user
  wants to contribute to PyTorch, pick a PyTorch issue, create or update a
  PyTorch PR/MR, debug PyTorch CI, handle PyTorch reviewer comments, asks for
  the PyTorch contribution recipe, or uses the one-word trigger "sweep" when
  the active repo/thread context identifies PyTorch.
---

# PyTorch PR Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Read [references/pr-history.md](references/pr-history.md) (merge patterns, stalled-PR lessons, pre-submit checklist) when choosing issues, auditing a PR, or debugging a stalled PyTorch contribution, and [references/lessons.md](references/lessons.md) where a section below points to it.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

PyTorch uses GitHub pull requests. If the user says "MR", treat it as a GitHub PR unless they explicitly point to a different forge.

**Repo:** [pytorch/pytorch](https://github.com/pytorch/pytorch) - large C++/Python ML framework. Contributions are reviewed by humans, routed by labels and module ownership, and validated through Dr. CI, HUD, PyTorchBot, EasyCLA, and `ciflow/*` CI labels.

**Core stance:** PyTorch allows AI-assisted development only with clear human ownership. AI-generated or lightly reviewed issue/PR/comment text must not be posted as if it is the contributor's own reasoning. The human contributor must understand the patch, review the diff, and take responsibility before any code or public content is submitted. PyTorch may close PRs that appear to be created by fully autonomous agents.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Warp Speed common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Warp Speed deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Warp Speed command does not allow.

- **Triage:** `.claude/skills/triaging-issues`, `.claude/skills/distributed-triage` (label meaning only)
- **Research:** `.claude/skills/scrub-issue`, `.claude/skills/aoti-debug`
- **Implement and test:** `.claude/skills/fix-issue`, `.claude/skills/docstring`, plus the subsystem skill for the touched area (for example `at-dispatch-v2`, `metal-kernel` or `pt2-bug-basher`)
- **PR and review:** `.claude/skills/pr-review-readiness`, `.claude/skills/pr-review`
- **CI and repair:** `.claude/skills/ghstack-ci`, `.claude/skills/ci-metrics`

## Hard gates before coding

Do these before editing code:

1. **Refresh current project rules.** PyTorch CI labels, bot commands, and contribution policy evolve. For substantial PR work, re-check `CONTRIBUTING.md`, `AI_POLICY.md`, the Ultimate Guide wiki, Bot commands, Continuous Integration, and recent merged PRs in the touched subsystem. Separate normal mainline PRs from release/cherry-pick/ghstack maintainer workflows before copying any pattern: recent merged traffic can be dominated by `release/*` cherry-picks, so learn CI, labeling, and validation style from them, but do not copy release-only shortcuts such as `ci-no-td`, generated release workflow edits, or release-script-only validation for a normal `main` PR.
2. **Use an actionable issue.** For new contributors, do not open a PR unless it is tied to an issue labeled `actionable`. If the issue was just opened, wait for maintainer triage. For new features, utilities, and core extensions, open a short issue/RFC first and do not include AI-generated solution text unless maintainers ask for a design.
3. **Check duplicate and prior art.** Search open PRs, merged PRs, and true closed-unmerged PRs by issue number, title keywords, error text, stack trace, module label, and touched file names. Treat rejected or stalled PR discussion as binding context, and apply the closure reason before opening or nudging another PR.
4. **Revalidate current behavior.** For older issues, reproduce against current `upstream/main`, current generated docs, or the current runtime path before coding. If the issue is already fixed, already documented, unsupported, tied only to a dead tool/check, or better solved at a lower shared layer, skip or redesign before touching code.
5. **Check labels and owners.** Confirm module labels, `oncall:*` issue ownership, release-note category, and likely reviewers from nearby code history and issue discussion.
6. **Scope down.** Prefer one issue, one behavior, one reviewable patch. Do not bundle cleanup, refactors, formatting churn, or opportunistic fixes.
7. **Respect the open-PR cap.** The configured target/cap is 20. Refresh live upstream limits and use any lower cap. Do not fill slots with weak, duplicate, docs-only, or already-fixed changes. Keep a portfolio across docs, tests, bug fixes, error checking, typing, and small cleanup so reviewer attention is not concentrated in one low-value area.
8. **AI policy checkpoint.** Before creating or editing a PR, marking it ready, or posting any comment or reply, require human review and explicit approval of the exact content. Provide the user with the diff, exact validation evidence, and a contained factual draft for the user to review and accompany with their own commentary. Do not post raw or lightly edited Codex text to PyTorch. Bot-command comments also require exact-content approval under current AGENTS.md.

## Bootstrap refresh and agent boundary

Read the [bootstrap evidence](references/bootstrap-report.md) for the current
source snapshot and verified environment limits. Refresh upstream `AGENTS.md`
as well as `AI_POLICY.md`: the live agent instructions require the user to
review and explicitly approve exact GitHub content and code before
submission. Complete local inspection, fixes, validation and a concrete review
packet first; an earlier generic push request is not evidence that the user has
read a new PyTorch patch. Preserve any human-policy stop on an existing thread.

Check the project or parent `.venv` before treating a missing tool as unavailable.
Upstream agent instructions say to ask the user before installing an absent
environment or choosing an unrecorded build configuration. The user's standing
answer for Warp Speed implementation and research is yes; set the environment up and
carry on:

- **Python-only change:** `./tools/nightly.py checkout -b <branch> -p .venv`, then
  `source .venv/bin/activate`. This is the documented pure-Python workflow and
  installs nightly binaries in minutes, with no compile.
- **C++, CUDA or codegen change:** create `.venv`, install `requirements.txt`, then
  build only with `python -m pip install -e . -v --no-build-isolation`, using this
  recorded configuration: `USE_CUDA=0 USE_DISTRIBUTED=0 USE_MKLDNN=0 BUILD_TEST=0`
  unless the change needs one of them. Code needing a GPU this machine lacks is
  tested in code and reported as unverified on that platform.
- Install `spin` and `lintrunner` into the same `.venv`.

Do not claim a source build from an unrelated installed wheel. Use `agent_space/` for repository scratch files.
Use the live Spin lint entrypoints; run `lintrunner -a` before an authorized
commit. Never suppress S101 merely to silence a stripping-sensitive assertion.
Generated `.pyi` files must be edited through their `.pyi.in` source templates.

Use `gh pr checks` or complete pagination: PyTorch PRs can exceed 100 checks.
Also query Actions by the exact head; two passing fork-safe checks and a Dr. CI
link-only comment do not mean the approval-gated build/test workflows ran.

## 1. Local setup

Use `{{you.checkouts}}/worktrees/pytorch/pytorch` as the default local clone unless the user has a different path. Remotes: `origin` is the fork `{{you.github}}/pytorch`, `upstream` is `pytorch/pytorch`. Read [Fresh clone](references/lessons.md#fresh-clone) when the clone is missing.

For local branch pushes, prefer the fork's SSH remote
(`git@github.com:{{you.github}}/pytorch.git`); verify with a dry-run push and use
`--force-with-lease` for a reviewed rebase. Never replace a remote branch
without first confirming the current PR head. Read
[Push transport](references/lessons.md#push-transport) when an auth check or push fails.

If a full local build is too expensive for a pure Python or docs task, use the narrowest viable environment, but say exactly what was and was not built.

## 2. Pick an issue

Prefer issues with all of:

- `actionable`
- `triaged`
- `good first issue`, `better-engineering`, or clear maintainer guidance
- a concrete failure, repro, desired behavior, or test gap that can be covered by a focused regression test
- a module owner/oncall label that points to reviewers

Avoid issues with:

- no `actionable` label for a new contributor PR
- active open PRs solving the same issue
- closed duplicate status unless maintainers explicitly want another fix
- closed PRs that PyTorchBot actually landed. A PR can show GitHub `closed` with empty `mergedAt` while carrying a `Merged` label and merge-bot comments. Treat those as merged and skip duplicate work.
- docs issues that are already fixed in current rendered docs, even if the issue is still open
- unsupported or de-prioritized subsystems such as legacy JIT Script docs unless a current maintainer explicitly asks for the change
- issues whose only value is satisfying a disabled/dead tool or CI gate such as an obsolete linkcheck
- old error-message issues where current `main` already emits a clear lower-layer error, unless maintainers ask for a specific new behavior
- issues that repeat a recently closed-unmerged approach without new maintainer signal
- ambiguous design questions, public API changes, or core architecture changes without maintainer buy-in
- complex compiler/backend behavior changes where you cannot explain the root cause, affected device/backend, fallback behavior, and expected performance impact
- release-only/cherry-pick work unless a maintainer explicitly asks for it
- issues whose only evidence is a private/internal repro you cannot inspect or replace with a public test
- dependency, CI, or platform changes where you cannot validate the relevant environment
- broad cleanup issues where maintainers asked for small partial PRs but the candidate file/module is already claimed, completed, or covered by an active stack

Useful discovery commands:

```bash
gh issue list --repo pytorch/pytorch --state open --label actionable --limit 100
gh issue view <issue> --repo pytorch/pytorch --comments
gh pr list --repo pytorch/pytorch --state open --search '<issue-number-or-keywords>'
gh pr list --repo pytorch/pytorch --state closed --search '<issue-number-or-keywords>'
gh search prs --repo pytorch/pytorch '<error text or file path>' --state all
```

Before selecting, read the issue body, comments, linked PRs, related issues, and any maintainer design notes.

For broad cleanup issues, use the maintainer's requested wording and scope. If the issue should remain open for other work, say `Part of #NNNNNN` or `Fixes part of #NNNNNN`, never plain `Fixes #NNNNNN`.

## 3. Sync and branch

Always start from a fresh upstream `main` unless continuing an existing PR branch.

```bash
cd {{you.checkouts}}/worktrees/pytorch/pytorch
git status --short && git branch --show-current
git fetch upstream && git checkout main && git pull --ff-only upstream main
git checkout -b fix/<issue>-short-description
```

If the user points to an existing PR, use that branch. Do not open a duplicate PR for the same issue.

## 4. Implement

- Before adding validation or changing error timing, trace the call path into the parser/native/C++ layer and compare sibling modules. Prefer the lowest shared layer that fixes all callers; avoid one-off Python constructor guards unless nearby modules already do the same or a maintainer asks for fail-fast behavior.
- Put regression tests next to the subsystem tests that already exercise the behavior. Recent merged fixes usually changed both implementation and a focused test file such as `test/inductor/*`, `test/dynamo/*`, backend tests, or docs tests.
- Keep public API/backward compatibility front and center. If changing public Python API, operator schema, serialization, binary shims, dispatch behavior, or generated code, look for dedicated policy docs and recent analogous PRs first.
- If touching `native_functions.yaml`, codegen, schemas, type stubs, generated files, or workflow templates, run the matching regeneration command and check generated diffs. If adding a new function or defaulted argument in `native_functions.yaml`, respect the forward-compatibility window: split C++ functionality and Python usage into separate PRs when required.
- Verify every referenced path, class, method, include, and generated symbol with `rg` or a build/lint check. PyTorch CI has caught PRs that referenced non-existent headers or misspelled helper methods.
- For performance changes, include a benchmark with before/after numbers, hardware, precision, backend, and variance. Do not claim speedups from intuition.
- Read [Implementation lessons](references/lessons.md#implementation-lessons) for compiler/backend, `TORCH_CHECK`, OpInfo/ModuleInfo, optimizer-test, stale-PR revival, cleanup, config-knob, generator, and platform-specific fixes.
- If the change was AI-assisted, the human contributor must personally review the entire diff before submission. Prefer draft PRs until the human can explain the implementation. Do not add fake or unverified `Co-authored-by` trailers; EasyCLA can block commits with unknown or mismatched coauthor identity.

## 5. Validate locally

Common commands (C++ tests need a build; docs build from `docs/`):

```bash
cd {{you.checkouts}}/worktrees/pytorch/pytorch
git diff --check
spin quicklint
spin quickfix
python test/run_test.py <test_module>
python test/<test_file>.py TestClass.test_name
pytest test/<test_file>.py -k '<substring>' -v
pyrefly check --summarize-errors
./build/bin/<test_binary> --gtest_filter=SuiteName.TestName
cd docs && make html
```

For docs PRs, also capture rendered evidence; read [Docs evidence](references/lessons.md#docs-evidence) first.

Validation rules:

- Add or update tests for behavior changes. If a test is impractical, explain why and provide the strongest available repro, smoke test, benchmark, or CI label.
- For issues filed against older PyTorch versions, capture current `main` behavior before and after the patch. If the behavior no longer reproduces, do not open or keep a PR alive just because the issue is still open.
- Use exact test names and outcomes in the PR body. "Tests pass" is too vague.
- Read [Validation lessons](references/lessons.md#validation-lessons) for hook/callback, backend/device, sparse-checkout, `ruff` version, or unrelated full-suite failures.
- Do not ask for review while local lint or a relevant test is knowingly failing unless the PR is explicitly a draft asking for help.

## 6. Commit and push

PyTorch uses EasyCLA. Use the user's GitHub-linked identity and avoid unknown coauthor trailers.

```bash
cd {{you.checkouts}}/worktrees/pytorch/pytorch
git add <files>
git -c user.name="{{you.name}}" -c user.email="{{you.email}}" commit -m '[module] Short imperative summary'
git show --stat --oneline --decorate -1        # inspect before pushing
git log -1 --format='%an <%ae>%n%B'
git push --set-upstream origin fix/<issue>-short-description
```

If EasyCLA reports "Missing ID" or "Not Signed", fix the commit email/coauthor trailers, force-push, then request exact-content approval before posting `/easycla`.

## 7. PR body and labels

Use PyTorch's compact style:

```markdown
Fixes #NNNNNN

Summary:
- What failed and why, with the issue/repro.
- What changed, scoped to the minimal fix.
- Any BC, release-note, or platform notes.

Test Plan:
- `exact command` - result
- `exact command` - result
```

For docs PRs, include exact docs validation plus rendered evidence and explain why current rendered docs are insufficient. For generated API docs, attach or offer a screenshot of the built page after `linux-docs`/docs-preview succeeds. For perf PRs, include benchmark tables. For issue fixes, include a minimal repro if the failure is subtle.

For nontrivial bug fixes or cherry-picks, use the [maintainer-style body](references/lessons.md#nontrivial-bug-fix-pr-body).

For AI-assisted work, do not let Codex post the PR body directly. Codex may prepare a draft body and evidence, but the user must review, edit, and own the final text. If quoting Codex analysis in a PR/comment, clearly contain it in a quote/code block and add human commentary explaining what the contributor verified and why it matters.

Every PR needs release-note/topic labeling, but choose the specific label carefully. Let the autolabel bot work first; if missing after a reasonable delay, add one with PyTorchBot or ask the reviewer which label is right.

- Docs PRs should normally use `topic: docs` plus the relevant `release notes: <module>` label when the change is user-facing. Do not spam `topic: not user facing` on docs PRs.
- Use `topic: not user facing` for internal tests, refactors, or maintenance changes that should not appear in release notes.
- PyTorchBot's documented `label` command adds labels; do not guess removal commands. If an extra label is non-blocking and you lack repo write access, avoid comment churn.

Do not add issue-only labels such as `oncall:*` to PRs; PyTorchBot may remove them.

## 8. CI, Dr. CI, HUD, and PyTorchBot

Always read the Dr. CI comment and HUD page before diagnosing CI.

Useful commands:

```bash
gh pr view <pr> --repo pytorch/pytorch --comments
gh pr checks <pr> --repo pytorch/pytorch
gh pr view <pr> --repo pytorch/pytorch --json labels,reviews,mergeStateStatus,statusCheckRollup
```

Interpretation:

- **Awaiting approval:** common on fork PRs. Ask a reviewer/maintainer to approve workflows; do not try to fix it in code.
- **New failures:** treat as your responsibility until proven otherwise. Read logs and reproduce or explain.
- **Flaky / broken trunk / unrelated failures:** confirm with HUD links, trunk comparison, or maintainer comment before saying unrelated. Recent merged PRs sometimes landed with red jobs only after reviewers explicitly marked them unrelated.
- **Merge failed:** read the merge-bot failure, rerun/rebase/fix as appropriate, then ask the reviewer to retry. Missing release-note/topic labels can block merge even after approval; fix categorization before asking for another merge attempt.
- **Label bot comments:** resolve `check-labels` by adding one `release notes: <module>` or `topic: not user facing`; do not leave this for reviewers.
- Read [CI and bot interpretation](references/lessons.md#ci-and-bot-interpretation) for active SEVs, closed-vs-merged state, workflow drift, `DIRTY` merge state, `Stale` labels, bot rebases, docs previews, and `ciflow/*` labels.

Common gates to expect: EasyCLA, Dr. CI/HUD, `check-labels`, Auto Request Review, CodeQL, BC Lint, lint/quick checks, docs previews, and module-specific `ciflow/*` jobs.

Read [Bot commands](references/lessons.md#bot-commands) for PyTorchBot syntax; every bot comment needs exact-content approval (hard gate 8). Do not run `@pytorchbot merge` unless you are acting with maintainer approval/role. Maintainers normally invoke it after approval; it adds `ciflow/trunk` and starts land checks. Release branches may reject normal merge commands; let maintainers handle release landing.

## 9. Fixing an open PR

When the user shares a PR, check it out (`gh pr checkout <pr> --repo pytorch/pytorch`, then `git fetch upstream`) and inspect before editing: PR body, labels, linked issue, commit authors, EasyCLA status; Dr. CI/HUD status, pending workflow approval, active SEVs; all review bodies and inline comments, not only checks; closed or open related PRs touching the same issue/files; merge/rebase state and whether the branch is stale; and whether recent closed-unmerged PRs reveal that the issue is already fixed, unsupported, tied to a dead check, or solved at the wrong abstraction layer.

Address concrete reviewer, bot, and CI feedback, including inline review comments attached to old commits, run focused validation, push to the existing branch, and prepare a short reviewer-facing comment with the exact fix and validation for the user to review/post. Do not treat a top-level acknowledgement as sufficient until every unresolved inline comment has been mapped to a code change, PR-body update, or explicit reason it no longer applies. If reviews are only terse approvals, still verify bot comments, labels, and Dr. CI/HUD before considering the PR healthy.

After reviewer-driven code changes, reread the PR body before reporting done. Update stale summaries, changed-file references, and test commands so the body matches the latest diff; stale PR bodies make otherwise-fixed review threads look unattended.

Reviewer replies are requests for the contributor's own understanding and judgment. Do not answer by pasting raw or lightly reviewed AI-generated text. Keep suggested replies short and specific, and ask the user to rewrite/approve them before posting. If a reviewer mentions AI policy, stop all public PR activity on that thread until the user has personally reviewed the patch and decided whether to respond.

If a PR is closed with an AI-policy comment, treat it as a trust/process failure, not a normal code-review closure. Do not argue, reopen, or immediately repost. Capture the lesson, avoid duplicate PRs, and only consider a future attempt if the human contributor can independently explain and own the work.

Read [Closed-unmerged repair](references/lessons.md#closed-unmerged-repair) when an audit finds a closed-unmerged pattern, and [Docs evidence](references/lessons.md#docs-evidence) before repairing docs PRs.

## Repair reporting and replenishment

Every PyTorch sweep uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Its ordered
project-specific check categories are `Dr. CI and HUD`, `Build and Test CI`,
`PyTorchBot and EasyCLA`, `Labels and Release Notes`, and `Documentation
Preview`, followed by the shared status tail. Identify bot and human findings
separately, execute every contributor-owned `Next Action Item`, and record
durable lessons in the canonical `Learn` phase row. Reconcile departed PRs and
replenish per [contribution queues](../../references/contribution-queues.md);
record lessons per [continuous learning](../../references/continuous-learning.md).

Launch fills slots up to the cap in hard gate 7; a queue target never
authorizes autonomous PyTorch publication. Report any missing human review or
environment prerequisite after preparing all independently executable work.
