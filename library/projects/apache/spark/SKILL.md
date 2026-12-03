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

- **Spark review and tests.** Reproduce the failure or test gap before editing.
  Match nearby helpers, test names and tags, error classes and golden files;
  check SQLConf behavior, compatibility, and PySpark parity. Prefer a regression
  test, keep an existing happy path green, and cover a boundary case when changing
  SQL, error classes, compatibility, configuration or Python/Scala bridging. Run
  `git diff --check` before committing; see the
  [CI triage rules](references/pr-repair.md#ci-triage-rules) for stale statuses.
- **Configuration claims.** Before publication, trace defaults, effective
  conditions, fallback scope, and public/internal status through the declaration
  and runtime callers. Check for platform limits; distinguish compilation failure
  from runtime fallback.
  Keep internal settings out of public configuration tables and explain their
  compatibility limits in advanced prose. A docs build proves rendering only.

## 1. Pick an issue (JIRA)

- In [Spark JIRA](https://issues.apache.org/jira/projects/SPARK/issues), look for
  open, unresolved, well-scoped issues (`starter` is a size hint); read the ticket
  and linked design. Before implementing, check JIRA links and search open GitHub
  PRs by JIRA ID; skip tickets another contributor's open PR targets.
- Use the JIRA ID in the branch name, commit message, and PR title (§6).

## 2. Sync with upstream, create branch (before any code changes)

- Use `origin` for the contributor account's fork and `upstream` for
  `https://github.com/apache/spark.git`. Fetch `upstream` and branch from current
  `upstream/master` before editing. Use the actual JIRA ID in
  `SPARK-xxxxx-short-description`; preserve unrelated local changes.

## 3. Implement (only after the new branch exists)

- Make only the changes needed for the JIRA; keep scope clear.
- **Code quality:** Follow [Spark contributing guide](https://spark.apache.org/contributing.html). Scala: run `./dev/scalafmt`. Match existing code style in the touched module.
- **Tests:** Add or extend tests as required. In tests that fix a specific JIRA, include the JIRA id in the test name or comment (e.g. `test("SPARK-38743: MISSING_STATIC_PARTITION_COLUMN")` or `// SPARK-38743: ...`).
- **Docs:** For new features or behavior changes, add docstrings or update docs under `docs/` as appropriate.

## 4. Commit

- Commit only fix files, not `PR_SPARK-xxxxx_body.md`. On commit or amend, set
  `--author` to the contributor account's configured name and email, not the OS
  identity. Use the PR title format (§6); prefer one clean commit for publication
  unless there is a reason to keep multiple commits.

## 5. Push

- When showing push commands, include an author-preserving amend step for
  correcting attribution (§4). Push only to the contributor account's fork
  (`origin`), never upstream. Use `--force-with-lease` for authorized pushes after
  a rebase. For pre-push hook failures without Python changes, see
  [PR repair](references/pr-repair.md#push-despite-failing-pre-push-hooks).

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
  - **JIRA assignee for credit:** {{you.github}}  - Required for Apache projects tracked in JIRA so committers can assign the JIRA to the contributor when the PR is merged.
- **Writing pass:** Review PR descriptions and replies for concise, natural prose while preserving JIRA ids, commands, test outcomes, and reviewer-facing facts. Use the Starfighter `humanizer` skill at `library/skills/humanizer/SKILL.md` for this pass. It is a writing aid, not an upstream publication gate.
- Optionally create a local `PR_SPARK-xxxxx_body.md` for copy-paste only; do not commit it.

## 7. After push: CI and rebase

- **Keep the PR rebased.** Rebase on latest **master**: `git fetch upstream && git rebase upstream/master`, then `git push --no-verify --force-with-lease origin <branch>`.
- If CI fails: fix and push; re-run may be automatic or trigger with an empty commit if needed.

## 8. Existing PR: user gives URL -> fetch latest, take actions

For a PR URL, use the selected-field fetch checklist in
[references/pr-repair.md](references/pr-repair.md) to identify current-head review,
CI, conflict, or base-update actions before editing. It also owns per-action
steps, CI triage, and PR comment examples.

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

**Branch name:** From the PR page, head is e.g. `{{you.github}}:SPARK-xxxxx-short-description` → use the part after the colon.

```bash
cd {{you.checkouts}}/apache_spark
git fetch origin
git checkout <branch-name>
git fetch upstream
git rebase upstream/master
```

After rebase, push with lease: `git push --no-verify --force-with-lease origin <branch-name>`.

### 8.2 Run local tests

Run sbt from the Spark root with `JAVA_HOME` and `PATH` pointing to JDK 17.
For restricted networking, set `SBT_OPTS` to
`-Dspark.driver.bindAddress=127.0.0.1 -Dspark.driver.host=127.0.0.1`.

- **SQL golden files:** `./build/sbt "sql/testOnly org.apache.spark.sql.SQLQueryTestSuite -- -z <name>.sql"`.
- **Focused suite:** `./build/sbt "sql/testOnly *QueryCompilationErrorsSuite"`;
  append ` -- -z <test-name>` inside the quotes to filter a suite.
- **Full module:** `./build/sbt "sql/test"` or `./build/sbt "catalyst/test"`.

For dependency resolution failures, run from the Spark root or fetch the missing
artifact with `mvn dependency:get -Dartifact=groupId:artifactId:version`.

### 8.3 CI triage essentials

- **Check statuses even if comments are empty.** A PR can have no review feedback but still have actionable CI failures. Do not conclude "nothing to do" until both comments and statuses are clean or still running.
- **If GitHub Actions logs are blocked, say so immediately.** If `gh` is unauthenticated or log access is unavailable, say that explicitly and ask the user either to authenticate `gh` or paste the failing check names/log snippets.
- Rebase and rerun the narrowest relevant local check before adding more code.

### 8.4 PR comment after every meaningful push

Leave a short PR comment after every meaningful push, including rebase-only pushes, CI-refresh pushes, or validation-only updates where no source file changed. Base it on what was actually done: rebase, one line per logical change, exact test command and result, and a closing line such as "Ready for CI."

- 2-4 sentences max. Sound like a human, not a changelog. A touch of humor is fine.
- Before posting a PR comment or review reply, apply the writing pass above and preserve the same JIRA id, commands, and test results.
- Only mention tests that were actually run.
