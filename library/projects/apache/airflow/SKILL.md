---
name: airflow-pr-contribution
description: >-
  Picks an Apache Airflow GitHub issue, implements the fix, and prepares
  branch/commit/PR on GitHub from fork to apache/airflow. Also sweeps
  existing/open Airflow PRs when the user shares a PR URL or author PR-list
  URL: inspect CI, reviewer/bot comments, stale/out-of-date state, fix
  actionable issues, push follow-up commits, and leave PR status comments.
  Use when the user wants to contribute to Airflow, pick an Airflow issue,
  do an Airflow PR, sweep open Airflow PRs/MRs, or says "follow the Airflow
  contribution recipe", "next Airflow fix", or the one-word trigger
  "sweep" when the active repo/thread context identifies Airflow.
---

# Apache Airflow PR Contribution Recipe

Command scope follows the [shared command contract](../../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../../references/contribution-quality.md](../../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

When the user asks to contribute a PR to Airflow, pick a GitHub issue, or "follow the recipe", do the following in order. **Issues and PRs both live on GitHub.** Before making any code changes: sync with upstream, create the branch (or use the existing PR branch); then implement. **Applies to both new PRs and updates to existing PRs.**

Detailed lessons (closed-loop quality loop, closure patterns, CI triage, testing gotchas, Airflow 3.x code patterns, UI repro, community tips) live in [references/lessons.md](references/lessons.md). Read the matching section when its trigger below applies.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Pulsar common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Pulsar deltas.
Maintainer skills explain labels, routing and review expectations; read them
for meaning and never act as a maintainer. No project skill authorizes a
write the current Pulsar command does not allow.

- **PR and publish:** `.agents/skills/airflow-pr-draft-summary`, `.agents/skills/airflow-publish-changes`

## Readiness matrix categories

Use this order, refreshed against live `.github/workflows/ci-amd.yml` and its
reusable workflows. Conditional skipped lanes are N/A only when
the selective-check outputs exclude them; required failures remain actionable.

| Category | Checks included |
| --- | --- |
| Static and type checks | Static checks, MyPy providers, translation and policy checks |
| Core and serialization tests | Non-DB core, SQLite, Postgres, MySQL, lowest-dependency core and serialization shards |
| Provider tests | Provider unit/database, lowest-dependency and distribution compatibility tests |
| SDK and shared tests | Task SDK, shared libraries, selected other SDK and CLI tests |
| Build and documentation | CI/PROD images, package distributions, constraints, documentation and spellcheck |
| Integration and E2E | System/integration, PROD-image E2E, Task SDK integration, Docker Compose, XCom and selected UI/Kubernetes/Helm lanes |
| Security and process | CodeQL, dependency review, newsfragment checks, Mergeable, Gen-AI disclosure |

Append the shared universal status tail. RFR requires scoped proof and no
unresolved contributor-owned gate; RFM additionally requires applicable hosted
checks and required human approval. Non-draft alone is not either readiness gate.

## Shared execution guardrails

Apply the shared [execution guardrails](../../../references/execution-guardrails.md). Project deltas:

- **Merge-ready means more than pushed code.** Treat an Airflow PR as ready only when it is current with `apache/main`, CI is green or any remaining red check is explained, actionable reviewer/bot comments are handled on the current head, scoped validation evidence is recorded, and the PR body/comment truthfully describes validation.
- **AI disclosure is a hard gate.** If generative AI helped author the PR or any GitHub comment, follow Airflow's Gen-AI guidelines before asking for review: include the PR-template AI disclosure checkbox plus `Generated-by:` line in every PR body, and add the required `Drafted-by:` footer to agent-drafted GitHub comments. For a batch-wide AI-attribution blocker, update every affected PR body, then post at most one concise acknowledgement in the thread where the maintainer raised it; do not add duplicate attribution comments to every PR when the PR-body disclosure already satisfies the requirement.
- **Respect maintainer bandwidth.** If maintainers warn about PR volume, do not open additional Airflow PRs. First fix all process issues on existing PRs, reduce review noise, and wait for maintainer direction before creating more work for the project.
- **Trust is the scarce resource.** A PR that is technically green can still be harmful if it solves the wrong issue, targets the wrong branch, repeats a rejected approach, or makes maintainers prove that the agent did not check its own work. Treat maintainer trust as a merge blocker.
- **Closed-loop quality.** For every new PR and sweep, prove the issue shape, verify version and branch target, match existing patterns, test the bug plus one edge seam, self-review with `git diff --check`, and close the loop on live CI after push. Steps are in the closed-loop PR quality loop in [references/lessons.md](references/lessons.md).

## New PR vs update to existing PR

| Context | What to do |
|--------|------------|
| **New PR** | Pick an issue (S1), sync and create a **new** branch from `main` (S2), implement, run pre-checks and tests (S4), commit and push, open PR. |
| **Update to existing PR** | Work on the **branch that is already the PR head** (do not create a second branch for the same issue). Rebase that branch on `apache/main` first, then make your changes, run pre-checks and tests (S4), commit and push (force-with-lease if you rebased). |

## 1. Pick an issue (GitHub)

- **Issue tracker:** [https://github.com/apache/airflow/issues](https://github.com/apache/airflow/issues) -- all Airflow issues and PRs live here.
- **Do NOT restrict to "good first issue".** That label is heavily contested and most are already claimed. Search all open bugs and features using broad queries:
  - `is:issue is:open label:kind:bug sort:created-desc no:assignee` -- recent unassigned bugs.
  - `is:issue is:open label:priority:high sort:created-desc no:assignee` -- high-priority bugs are impactful and often unclaimed.
  - `is:issue is:open label:kind:bug -label:area:UI created:>YYYY-MM-DD no:assignee` -- recent bugs excluding UI (use a date ~7 days ago).
- **Batch contribution mix:** When the user asks for multiple PRs and does not explicitly ask for documentation-only work, do not cluster the batch into docs-only changes. Pick a diverse portfolio across code surfaces such as core/runtime, task SDK, CLI/API, providers, UI, Helm, tests, or developer tooling. Aim for at most one docs-only PR in a batch of five, and prefer fixes that add or update regression tests.
- **Be bold, but prove it.** "Bold" means taking well-scoped code issues with real behavioral impact, not speculative rewrites. Favor issues where you can reproduce the failure or add meaningful test coverage, even if the fix touches trickier Airflow areas. Do not downgrade a broad contribution request into typo/docs-only work just because it is easier to validate.
- Prefer **well-scoped** issues (clear problem, single fix). `priority:high` + `area:core` or `area:logging` bugs are especially good picks -- impactful, unclaimed, and well-defined.
- **Mandatory -- no duplicate work:** Do **not** start implementing until you have confirmed that **no open PR** already fixes this issue. Otherwise your PR will be closed as duplicate and the work is wasted. For **every** candidate issue before you branch or code:
  1. Open the issue page and check the **timeline** for "mentioned in PR #..." or "linked pull request" from another author.
  2. Read the **issue comments** and any linked PR discussion. If a maintainer already explained why an approach is wrong in a linked PR, treat that as binding design guidance and do not repeat it.
  3. Search [apache/airflow pull requests](https://github.com/apache/airflow/pulls) for the issue number (e.g. `62622` or `Fixes #62622`). Confirm **0 open + 0 closed PRs** for that issue number.
  **Skip the issue** if any open PR from someone else already targets it; pick a different issue.
  If there is a **closed** PR, read why it was closed before doing anything. If maintainers rejected the approach, either skip the issue or explicitly choose a different fix direction.
- Note the **issue number** (e.g. `#62622`). The PR title and commit message should reference it (e.g. `Fix ... (#62622)`).
- Fetch issue details if needed to confirm scope and component (core, providers, UI, etc.).
- Before choosing, check competing-contributor comments, version labels (`affected_version:main_branch` vs 2.x targets such as `v2-11-test`), and whether the reproduced behavior matches the issue; details in the issue-selection section of [references/lessons.md](references/lessons.md).

## 2. Sync with upstream, create branch (before any code changes)

**Do this before making any fixes.** The default branch is `main`. Prefer running these commands in the agent environment where possible.

```bash
cd /Users/dejain/nvidia/oss/worktrees/apache/airflow
git fetch apache
git checkout main
git pull apache main
git checkout -b fix-NNNNN-short-description
```

Use the **actual issue number** in the branch name (e.g. `fix-62622-s3-dag-bundle-recursive-stale-delete`). If there are uncommitted changes: `git stash push -m "wip"` before the above, then `git stash pop` after creating the branch.

**Remotes (one-time):** Ensure **origin** = your fork (e.g. `git@github.com:deepujain/airflow.git`) and **apache** = upstream: `git remote add apache https://github.com/apache/airflow.git` if missing.

## 3. Implement (only after the new branch exists)

- Make only the changes needed for the issue; keep scope clear.
- **Code quality:** Pay attention to **ruff**, **mypy**, and **type annotations**. Use [prek-hooks](https://github.com/apache/airflow/blob/main/contributing-docs/08_static_code_checks.rst#prerequisites-for-prek-hooks) to catch issues before push.
- **Style:** Follow [Airflow coding style](https://github.com/apache/airflow/blob/main/contributing-docs/05_pull_requests.rst#coding-style-and-best-practices). Match existing code in the touched module (e.g. `airflow-core/`, `providers/amazon/`, `providers/google/`).
- **Tests:** Prefer adding or extending a test so CI and reviewers see coverage. For new operators/features, consider an example DAG (see [custom operator guide](https://github.com/apache/airflow/blob/main/airflow-core/docs/howto/custom-operator.rst)).
- **Docs:** For new features add docstrings or docs under `docs/` as appropriate.
- Before touching secrets masking, `sync_dag_to_db` tests, `airflow.sdk` imports, provider optional dependencies, or Helm `secretName` docs, read the testing gotchas and code patterns in [references/lessons.md](references/lessons.md).

## 4. Pre-checks and tests (HARD GATE -- before commit)

**This is a hard gate. Do NOT commit or push until these pass.** Skipping this step wastes the user's time fixing avoidable CI failures after the PR is created.

### 4a. Ruff (always run)

Run `ruff check <changed-files>` and `ruff format --check <changed-files>` on every changed file before committing. If ruff reformats files you did not intend to change, run `git restore <path>` on those paths.

### 4b. Run your test locally (always run)

Run the specific test(s) you added or modified: `uv run --project <PROJECT> pytest <test-file>::<TestClass>::<test_method> -xvs`. **This must pass before commit.** Pick the project whose `pyproject.toml` owns the test or reproducer (for example `airflow-core`, `providers/ssh`, or `providers/sftp`). If the bug reproduces through a consuming package, run the smoke test from that consumer project too. If `uv` lacks required system dependencies, fall back to `breeze run pytest <tests> -xvs`. If `uv run` hits sandbox issues, run with `--required_permissions ["all"]`.

### 4c. Static checks (prek -- optional, rely on CI if broken)

- Run: `prek run --from-ref main --stage pre-commit`
- If local hooks fail due to env, use the prek fallbacks in [references/lessons.md](references/lessons.md) or commit with `--no-verify` and **rely on CI**.

### 4d. Provider tests (when touching providers)

- First try: `uv run --project <provider-project> pytest <provider-test-path> -xvs`.
- If the failure is triggered through another provider or package, also run a smoke test from the consuming project (for example `uv run --project providers/sftp python -c 'from airflow.providers.sftp.hooks.sftp import SFTPHook'`).
- If `uv` lacks system dependencies or Docker is unavailable, follow the Breeze fallbacks in [references/lessons.md](references/lessons.md).

### 4e. Helm chart changes

- Run helm tests: `pytest helm-tests/tests/helm_tests/airflow_aux/ ...` (with network so K8s schema validation can run), or `breeze testing helm-tests --use-xdist`.
- For **comment-only or docs-only** chart changes (for example `chart/values.yaml` documentation), run the scoped static checks first: `prek run --stage pre-commit --files chart/values.yaml`. This already exercises chart lint, kubeconform, YAML lint, and related hooks for the touched file.
- **When your change alters behavior** (e.g. which components get an env var or annotation), **update the relevant test expectations** (e.g. in `test_airflow_common.py` or `test_annotations.py`) so CI passes.

### 4f. Evidence gate for environment-sensitive fixes

- **Do not open a PR based on code reading or AI intuition alone.** You must have concrete evidence that the fix works for the reported behavior.
- **Do not open AI-only PRs.** Code reading, speculative reasoning, or a unit test for a guessed design is not enough. Airflow maintainers expect evidence tied to the real reported failure.
- For **environment-sensitive** issues -- especially **CeleryExecutor**, worker health, brokers, triggerer/executor interactions, Helm/Kubernetes behavior, networking/proxy behavior, auth flows, and external-service integrations -- unit tests alone are often insufficient. Before commit/push, collect realistic evidence (real environment, integration/system test, or exact reproducer before and after) per the evidence options in [references/lessons.md](references/lessons.md). Without it, **do not open a ready PR**: stop and say what evidence is missing, or keep the work local/draft-only with an explicit note that the fix was **not validated in a real environment**.

## 5. Commit

- **Commit only the fix files.** Do not commit unrelated reformats from ruff-format or other hooks; `git restore` out-of-scope auto-formatted files. Do **not** add or commit any `PR_NNNNN_body.md` if you create one for copy-paste.
- **Author:** Deepak Jain &lt;deepujain@gmail.com&gt; (must show as "Deepak Jain", not the GitHub username dejain). Always use `--author` on both commit and amend.
- **Message:** Short summary and issue reference. Example: `Fix S3DagBundle to delete stale dags recursively (#62622)`. Use **single quotes** in shell to avoid zsh history expansion.
- **Commit command (author):**
  `git commit --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m 'Fix ... (#NNNNN)'`

## 6. Push

- **When giving push commands to the user**, always prefix with the amend step so they can fix tool-attribution text or an incorrect host-provided author. Include `--author` so the author stays "Deepak Jain". Give the full block:
  ```bash
  cd /Users/dejain/nvidia/oss/worktrees/apache/airflow
  git commit --amend --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m 'Fix ... (#NNNNN).'
  git push --no-verify --set-upstream origin fix-NNNNN-short-description
  ```
  Use the **actual** issue number and commit message for the current PR.
- Push to **your fork** (origin), not apache.
- After rebasing: `git push --no-verify --force-with-lease origin <branch>`. If pre-push hooks fail locally (same env issues as pre-commit), use `git push --force-with-lease --no-verify origin <branch>`.

## 7. Before opening the PR (design and scope)

- **Fix direction and scope:** Prefer the root-cause fix and the codebase pattern over a minimal symptom fix; read the design and scope notes in [references/lessons.md](references/lessons.md).
- **Read linked history first:** If the issue already has a linked PR, prior attempt, or maintainer design explanation, read it before deciding on the fix. Do not reopen the same argument with a fresh PR.
- **Closed-PR postmortem first:** Before opening a new Airflow PR, inspect recent closed PRs by the contributor and any closed PRs for the same issue. If maintainers closed prior work for duplicate scope, wrong target branch, weak evidence, wrong docs claim, or rejected design direction, encode that lesson in the new plan before editing. Known closure patterns are in [references/lessons.md](references/lessons.md).
- **Docs claims need source-of-truth proof:** For docs PRs, verify the claim against the code, release scripts, rendered docs, or maintainer comments. If you cannot prove the documentation statement is true, do not open the PR. A locally passing docs check only proves formatting, not correctness.
- **Visual evidence for UI/UX changes:** If a PR changes UI appearance, layout, contrast, icons, colors, copy placement, empty states, or interaction affordances, include a screenshot or short before/after visual in the PR body or as an immediate PR comment. Do this proactively before reviewers ask. For dark/light-theme fixes, show the affected theme and the exact component state that changed.
- **No tool attribution in commits:** Do not add coding-agent attribution to commit messages. If the host added it, amend before push (S6). This is separate from the mandatory PR-body `Generated-by:` disclosure required for Gen-AI assisted work.

## 8. Open the PR (GitHub)

- **Where:** GitHub. Create the PR from your fork's branch to **apache/airflow** (base branch **main**).
- **Deep link:** Always provide a clickable URL that opens the "New PR" page with source and destination branches pre-selected:
  `https://github.com/apache/airflow/compare/main...<github-username>:airflow:<branch>?expand=1`
  Replace `<github-username>` with the configured GitHub username and `<branch>` with the actual branch name.
- **Title:** Short summary and issue, e.g. `Fix S3DagBundle to delete stale dags recursively (#62622)`.
- **PR body file:** Always create a local `PR_NNNNN_body.md` (do not commit it) with this format:
  ```
  **Title:** <PR title here>

  ## Summary
  <one short paragraph: what problem and what the fix does>

  ## Changes
  - **`path/to/file.py`** -- <what changed>

  ## Test plan
  - [x] <tests added or existing tests that cover the change>
  - [ ] CI passes (ruff, mypy, pytest)

  ##### Was generative AI tooling used to co-author this PR?

  - [X] Yes (OpenAI Codex)

  Generated-by: OpenAI Codex following [the guidelines](https://github.com/apache/airflow/blob/main/contributing-docs/05_pull_requests.rst#gen-ai-assisted-contributions)

  Fixes #NNNNN
  ```
  The **Title:** line at the top is mandatory -- the user copies it into the GitHub PR title field.
- **Description (format that gets merged):**
  - **Screenshots / visual proof** -- Required for UI/UX visual changes. Embed or link a before/after screenshot when appearance, contrast, layout, or interaction visuals changed.
  - **Why no new tests** -- Only if you truly did not add a test; briefly justify. Prefer adding a test so this section is unnecessary.
  - **Evidence it works** -- For environment-sensitive fixes, include the concrete environment or reproducer you used (for example docker-compose Celery worker + Redis broker, Breeze integration test, Helm test, or the exact smoke test).
  - **AI disclosure** -- If Gen-AI assisted the PR, include the checked checkbox and `Generated-by:` line from `.github/PULL_REQUEST_TEMPLATE.md`. Never omit this from Airflow PRs opened or updated by an agent.
- **Writing pass:** Before handing off `PR_NNNNN_body.md` or any PR reply/comment text, run the final prose through the Pulsar `humanizer` skill at `library/skills/humanizer/SKILL.md`. Keep issue numbers, commands, test evidence, and maintainer-facing facts unchanged.

## 9. During review (after the PR is created)

**When the user shares a PR URL, it means there is something to act on:** reviewer comments, CI/CD failures, merge conflicts, or a requested rebase. **Read the PR page first** to find out what needs attention before assuming "just rebase". Check reviewer comments, commit/PR statuses, and any requested changes, then act on what you find.

If the user shares an Airflow author PR-list URL or says "open Airflow PRs/MRs", treat that as a request to sweep every currently open PR for that author in `apache/airflow`: list PRs, inspect review comments, CI checks, out-of-date state, and stale/cancelled statuses for each PR; fix actionable issues on existing branches; push follow-up commits directly; leave short PR status comments; then re-check and record green/rerunning/blocked status in the canonical PR readiness matrix. Present that matrix according to the shared sweep output contract; render an image only when explicitly requested.

At the start of every repeated sweep, reconcile departed PRs per the shared [contribution queue procedure](../../../references/contribution-queues.md). Include a departed-PR table before the open-PR table whenever anything merged or closed since the previous sweep.

Every Airflow sweep, including plain `sweep`, uses the shared [sweep output contract](../../../references/sweep-output-contract.md). Do not rename its columns or substitute an Airflow-specific table. In `Review Comments`, identify GitHub Actions and CI bots, pre-commit-ci, Greptile, CodeRabbit, other AI review bots, and human reviewers separately when present.

### Sweep learning

Run the learning loop in [continuous learning](../../../references/continuous-learning.md) on every sweep. Record Airflow learning evidence in the canonical `Learn` phase row and put the exact skill/log update and validation under `Validation and receipts`. Do not append a project-specific lessons table to the final response. Put durable rules in [references/lessons.md](references/lessons.md) and receipts in [references/learning-log.md](references/learning-log.md).

### Sweep queue replenishment

Run `launch` or `train` for repair and eligible new contributions. Plain `sweep` is repair-only, whether invoked manually or by a scheduled task. Follow the shared [contribution queue procedure](../../../references/contribution-queues.md) and [queue policy](references/queue-policy.md). Report the outcome explicitly in the sweep output: `opened new PR`, `issue selected, PR in progress`, or `replenishment skipped` with the exact blocker such as duplicate risk, repository policy, no accepted issue, or no strong candidate.

### Review follow-up

- **Check statuses even if comments are empty.** A PR can have no review feedback but still have actionable CI failures. Do not say "nothing to do" until both comments and statuses are clean or still running. If Actions logs are unavailable or stale/cancelled duplicate statuses keep the PR red, follow CI triage in [references/lessons.md](references/lessons.md).
- **Screenshot requests are actionable.** If a reviewer asks for a screenshot, visual diff, recording, or "what does this look like?", produce the artifact, host or attach it, and reply on the PR. Then sweep other open UI/UX PRs for the same missing visual-evidence gap and add screenshots proactively where needed. If the screenshot/repro shows a second UI-consumed endpoint or state still has the bad value, extend the fix and test coverage before posting evidence. See UI repro follow-through in [references/lessons.md](references/lessons.md).
- **Leave a short PR comment after every meaningful push.** Rebase-only pushes, CI-refresh pushes, and validation-only updates should still leave a 2-4 sentence comment saying what changed in the branch state and what was verified locally. For metadata-only batch fixes such as adding missing AI disclosure to PR bodies, avoid per-PR comment noise unless a maintainer asked for a reply on that specific PR.
- **Attribute agent-drafted GitHub comments.** Every PR/issue comment drafted by an agent must end with a footer on its own paragraph:
  `---`
  `Drafted-by: OpenAI Codex (no human review before posting)`
  Use the reviewed-by form only when a human has explicitly reviewed the exact draft and approved posting it.
- If maintainers say the PR feels agentic or disregards feedback, respond with concrete repair, better validation, or silence. Do not post identity/personhood reassurance as a substitute for addressing the code/review issue.
- Never use the em dash character in comments.
- For reversing the approach, follow-up requests, maintainer title changes, CI triage, and comment style, read the review handling, CI triage, and PR comment style sections in [references/lessons.md](references/lessons.md).

## 10. After push: CI and rebase

- **Keep the PR rebased.** Otherwise the build may fail due to unrelated changes. When GitHub shows the branch out-of-date with the base branch, rebase and retest before adding more code: `git fetch apache && git rebase apache/main`, then `git push --no-verify --force-with-lease origin <branch>`.
- If CI fails (ruff, mypy, tests): fix and push; re-run may be automatic or trigger with an empty commit if needed.

## Trigger phrases (for the user)

- "sweep" (when the active repo/thread context identifies Airflow.)
- "Pick an Airflow issue and do the full PR recipe."
- "Next Airflow PR: find an issue, implement, and prepare branch, commit, and PR."
- "Follow the Airflow contribution recipe."
- "Update my existing Airflow PR: run pre-checks and tests, then commit and push."
