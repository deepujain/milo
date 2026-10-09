---
name: spark-pr-contribution
description: >-
  New PR: pick JIRA (SPARK-xxxxx), implement, branch, commit, push, open PR.
  Existing/open PRs: user gives a PR URL or author PR-list URL; fetch latest,
  take actions such as fixes, rebase, local tests, stale CI/status refresh,
  and push; then generate a ready-to-paste PR comment from changes made and
  local test results. Use for "new Spark PR", "follow Spark recipe", "here is
  my Spark PR URL - take actions", "address this PR", "sweep my Spark PRs",
  or "generate PR comment". Also use the one-word trigger "sweep" when the
  active repo/thread context identifies Spark.
---

# Apache Spark PR Contribution Recipe

Command scope follows the [shared command contract](../../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../../references/contribution-quality.md](../../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

- **New PR (create from scratch):** User says "pick a Spark issue" or "follow the recipe" → follow **§1–§7** (pick JIRA, branch, implement, commit, push, open PR).
- **Existing PR (take actions):** User **gives the PR URL** (reviewer comments, CI failures, conflicts, or rebase) → follow **§8**: fetch that PR, get branch + CI + reviewer comments, then take actions (fix, rebase, test, push, PR comment).

**Issues are tracked in JIRA (SPARK-xxxxx); PRs are on GitHub.** No GitHub issues for Spark. Before making any code changes for a new PR: sync with upstream, create the branch; then implement.

## Shared execution guardrails

Apply the shared [execution guardrails](../../../references/execution-guardrails.md). Project deltas:

- **Merge-ready means more than pushed code.** Treat a Spark PR as ready only when it is current with `upstream/master`, CI is green or any remaining red check is explained, actionable reviewer/bot comments are handled on the current head, scoped sbt/Python evidence is recorded, and the PR body/comment truthfully describes validation.

## Closed-loop PR quality loop

Use this loop for both new Spark PRs and existing PR sweeps:

1. **Prove the issue shape before editing.** Turn the JIRA/report into a concrete failing path, error class, golden-file expectation, test gap, or module-level behavior before changing code.
2. **Match existing patterns.** Inspect nearby Spark tests/helpers/error classes/golden files for naming, compatibility, tags, SQLConf behavior, PySpark parity, and style before adding a new pattern.
3. **Pre-answer reviewer and bot concerns.** Before opening or updating the PR, ask what reviewers, linters, and CI are likely to flag: missing test coverage, stale golden output, missed PySpark/Scala parity, broad scope, style/formatting, or touching generated docs without regeneration.
4. **Test the bug, the non-bug, and the edge seam.** Prefer a regression test for the reported failure, keep an existing happy path green, and cover one boundary/negative case when the fix changes SQL behavior, error classes, compatibility, config, or Python/Scala bridging.
5. **Self-review before commit.** Run `git diff --check`, read the final diff as a reviewer, and remove accidental refactors, dead code, debug output, unrelated formatting, and untracked PR body files from the commit.
6. **Close the loop after push.** Re-read live CI and review comments on the current head. If feedback is actionable, fix it. If a red check is stale/cancelled/unrelated, verify the current head and retrigger with the least-invasive safe action, usually an empty commit when direct rerun is unavailable.
7. **Report exact state.** End with which PRs are green, which are rerunning, which still have actionable comments, and which are blocked by permissions, infrastructure, or maintainer direction.

## 1. Pick an issue (JIRA)

- Find issues in **JIRA**: [Apache Spark JIRA](https://issues.apache.org/jira/projects/SPARK/issues). Filter for open/unresolved; label **starter** often indicates smaller scope.
- Prefer **well-scoped** issues (clear problem, single fix). Check the JIRA description and any linked design docs.
- **Avoid duplicates:** Before implementing, check the JIRA for "links to" or "mentioned in" an existing **open** GitHub PR. Search [apache/spark pull requests](https://github.com/apache/spark/pulls) for the JIRA id (e.g. `SPARK-38743` or `38743`). **Skip** the issue if an open PR from someone else already targets it.
- Note the **JIRA id** (e.g. `SPARK-38743`). Branch name, PR title, and commit message must reference it. PR title format: `[SPARK-xxxxx][COMPONENT] Short title` (e.g. `[SPARK-38743][SQL] Test the error class: MISSING_STATIC_PARTITION_COLUMN`).

## 2. Sync with upstream, create branch (before any code changes)

**Do this before making any fixes.** The default branch is **master**.

```bash
cd /Users/dejain/nvidia/oss/apache_spark
git remote add upstream https://github.com/apache/spark.git
git fetch upstream
git checkout master
git pull upstream master
git checkout -b SPARK-xxxxx-short-description
```

Use the **actual JIRA number** in the branch name (e.g. `SPARK-38743-missing-static-partition-column-test`). If there are uncommitted changes: `git stash push -m "wip"` before the above, then `git stash pop` after creating the branch.

**Remotes (one-time):** **origin** = your fork (e.g. `git@github.com:deepujain/apache_spark.git`), **upstream** = `https://github.com/apache/spark.git`.

## 3. Implement (only after the new branch exists)

- Make only the changes needed for the JIRA; keep scope clear.
- **Code quality:** Follow [Spark contributing guide](https://spark.apache.org/contributing.html). Scala: run `./dev/scalafmt`. Match existing code style in the touched module.
- **Tests:** Add or extend tests as required. In tests that fix a specific JIRA, include the JIRA id in the test name or comment (e.g. `test("SPARK-38743: MISSING_STATIC_PARTITION_COLUMN")` or `// SPARK-38743: ...`).
- **Docs:** For new features or behavior changes, add docstrings or update docs under `docs/` as appropriate.

## 4. Commit

- **Commit only the fix files.** Do **not** add or commit any `PR_SPARK-xxxxx_body.md` if you create one for copy-paste.
- **Author:** Deepak Jain &lt;deepujain@gmail.com&gt; (must show as "Deepak Jain", not the GitHub username dejain). Always use `--author` on both commit and amend.
- **Message:** PR-style title with JIRA and component. Example: `[SPARK-38743][SQL] Test the error class: MISSING_STATIC_PARTITION_COLUMN`. Use **single quotes** in shell to avoid zsh history expansion.
- **Commit command (author):**
  `git commit --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m '[SPARK-xxxxx][COMPONENT] Title'`
- **Prefer a clean final PR history.** Iterate locally as needed, but before the final push prefer squashing the branch to one clean `[SPARK-xxxxx][COMPONENT]` commit unless there is a clear reason to preserve multiple commits.

## 5. Push

- **When giving push commands to the user**, prefix with the amend step so they can remove host-added tool attribution or fix an incorrect author. Include `--author` so the author stays "Deepak Jain":
  ```bash
  cd /Users/dejain/nvidia/oss/apache_spark
  git commit --amend --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m '[SPARK-xxxxx][COMPONENT] Title'
  git push --no-verify --set-upstream origin SPARK-xxxxx-short-description
  ```
  Use the **actual** JIRA id and commit message for the current PR.
- Push to **your fork** (origin), not upstream.
- After rebasing: `git push --no-verify --force-with-lease origin <branch>`. If a pre-push hook fails on a PR with no Python changes, read [references/pr-repair.md](references/pr-repair.md).

## 6. Open the PR (GitHub)

- **Where:** GitHub. Create the PR from your fork's branch to **apache/spark** (base branch **master**).
- **Deep link:** Always provide a clickable URL that opens the "New PR" page with branches pre-selected:
  `https://github.com/apache/spark/compare/master...<github-username>:spark:<branch>?expand=1`
  Replace `<github-username>` with the configured GitHub username and `<branch>` with the actual branch name.
- **Title:** `[SPARK-xxxxx][COMPONENT] Short title`. Component examples: SQL, Core, PySpark, MLlib, Build.
- **Description (format that gets merged):**
  - **Summary**  - One short paragraph: what problem and what the fix does.
  - **Change**  - Bullet list: for each file, path then what changed.
  - **Tests**  - What tests were added or how the change was tested (or **Why no new tests** with brief justification).
  - **Fixes SPARK-xxxxx**  - So the JIRA is linked.
  - **JIRA assignee for credit:** deepujain  - Required for Apache projects tracked in JIRA so committers can assign the JIRA to the contributor when the PR is merged.
- **Writing pass:** Review PR descriptions and replies for concise, natural prose while preserving JIRA ids, commands, test outcomes, and reviewer-facing facts. Use the Pulsar `humanizer` skill at `library/skills/humanizer/SKILL.md` for this pass. It is a writing aid, not an upstream publication gate.
- Optionally create a local `PR_SPARK-xxxxx_body.md` for copy-paste only; do not commit it.

## 7. After push: CI and rebase

- **Keep the PR rebased.** Rebase on latest **master**: `git fetch upstream && git rebase upstream/master`, then `git push --no-verify --force-with-lease origin <branch>`.
- If CI fails: fix and push; re-run may be automatic or trigger with an empty commit if needed.

## 8. Existing PR: user gives URL -> fetch latest, take actions

When the user shares a PR URL, it means there is something to act on: reviewer comments, CI/CD failures, merge conflicts, or a requested rebase. **Read the PR page first** to find out what needs attention before assuming "just rebase". Check reviewer comments, commit/PR statuses, and any requested changes, then act on what you find. Read [references/pr-repair.md](references/pr-repair.md) for the fetch checklist, per-action steps, CI triage rules, and PR comment examples.

If the user shares a Spark author PR-list URL or says "open Spark PRs/MRs", treat that as a request to sweep every currently open PR for that author in `apache/spark`: list PRs, inspect review comments, CI checks, out-of-date state, and stale/cancelled statuses for each PR; fix actionable issues on existing branches; push follow-up commits directly; leave short PR status comments; then re-check and report green/rerunning/blocked status in a table with one row per PR.

Reconcile departed PRs per [contribution queues](../../../references/contribution-queues.md) and [continuous learning](../../../references/continuous-learning.md), including linked JIRA and overlapping PRs.

Every Spark sweep uses the shared
[sweep output contract](../../../references/sweep-output-contract.md). Identify
GitHub Actions, Spark QA or Jenkins, Greptile, CodeRabbit, other AI review bots,
and human reviewers separately in `Review Comments`. Record learning and skill
updates in the canonical `Learn` phase row and `Validation and receipts`
section, not in a project-specific table.

### Sweep readiness and replenishment

Use these ordered readiness categories from the live Build and notification
workflows: Build and tests; Static and dependencies; Documentation and UI;
CI reporting; Contribution policy. Append the shared universal tail. Separate
successful exact-head fork jobs from upstream aggregate reporting and human
approval; a stale Build proxy is not a failed source test. When upstream `Build`
statuses stay queued or red on an unchanged head, read
[references/lessons.md](references/lessons.md).

Launch and Train use the shared live target/cap and independent candidate rules.
A maintainer-owned CI reporting failure on an existing PR does not block an
unrelated qualified candidate. Plain sweep remains repair-only.

### 8.1 Switch to the PR branch and sync

**Branch name:** From the PR page, head is e.g. `deepujain:SPARK-xxxxx-short-description` → use the part after the colon.

```bash
cd /Users/dejain/nvidia/oss/apache_spark
git fetch origin
git checkout <branch-name>
git fetch upstream
git rebase upstream/master
```

After rebase, push with lease: `git push --no-verify --force-with-lease origin <branch-name>`.

### 8.2 Run local tests

Spark uses **sbt**. Set Java and driver bind address so tests can run in restricted environments:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export PATH="$JAVA_HOME/bin:$PATH"
export SBT_OPTS="-Dspark.driver.bindAddress=127.0.0.1 -Dspark.driver.host=127.0.0.1"
cd /Users/dejain/nvidia/oss/apache_spark
```

- **SQL golden-file tests** (e.g. for date/timestamp/error-class changes):
  `./build/sbt "sql/testOnly org.apache.spark.sql.SQLQueryTestSuite -- -z <name>.sql"`
  Examples: `-z date.sql`, `-z timestamp.sql`, `-z datetime-legacy.sql`, `-z timestamp-ansi`.
- **Single test suite or test name:**
  `./build/sbt "sql/testOnly org.apache.spark.sql.errors.QueryExecutionAnsiErrorsSuite -- -z SPARK-49642"`
  Or e.g. `./build/sbt "sql/testOnly *QueryCompilationErrorsSuite"` for compilation-error tests.
- **Full module tests** (slower): `./build/sbt "sql/test"` or `./build/sbt "catalyst/test"`.

If **Maven/sbt dependency resolution** fails (e.g. missing jar in `~/.m2`), install the missing artifact (e.g. `mvn dependency:get -Dartifact=groupId:artifactId:version`) or run from repo root so dependencies resolve.

### 8.3 CI triage essentials

- **Check statuses even if comments are empty.** A PR can have no review feedback but still have actionable CI failures. Do not conclude "nothing to do" until both comments and statuses are clean or still running.
- **If GitHub Actions logs are blocked, say so immediately.** If `gh` is unauthenticated or log access is unavailable, say that explicitly and ask the user either to authenticate `gh` or paste the failing check names/log snippets.
- Rebase and rerun the narrowest relevant local check before adding more code.

### 8.4 PR comment after every meaningful push

Leave a short PR comment after every meaningful push, including rebase-only pushes, CI-refresh pushes, or validation-only updates where no source file changed. Base it on what was actually done: rebase, one line per logical change, exact test command and result, and a closing line such as "Ready for CI."

- 2-4 sentences max. Sound like a human, not a changelog. A touch of humor is fine.
- Before posting a PR comment or review reply, apply the writing pass above and preserve the same JIRA id, commands, and test results.
- Only mention tests that were actually run.
