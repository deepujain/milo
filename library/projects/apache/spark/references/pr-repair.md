# Spark existing-PR repair details

Read this when repairing an existing Spark PR: reading PR state, triaging CI,
pushing past hooks, or drafting the follow-up PR comment.

## Fetch PR state and reviewer comments (do this first)

Use authenticated `gh` with selected fields. Set `evidence` to an ignored
directory inside the selected PR worktree; save responses there instead of
printing whole PR pages or response bodies. Substitute the selected PR number:

```bash
gh pr view <number> --repo apache/spark \
  --json state,baseRefName,baseRefOid,headRefName,headRefOid,headRepositoryOwner \
  > "$evidence/pr.json"
gh pr view <number> --repo apache/spark --json reviewDecision,statusCheckRollup \
  > "$evidence/checks.json"
gh api --paginate repos/apache/spark/pulls/<number>/comments \
  --jq '.[] | {id,author:.user.login,commit_id,path,line,in_reply_to_id,body,html_url}' \
  > "$evidence/review-comments.jsonl"
gh api --paginate repos/apache/spark/pulls/<number>/reviews \
  --jq '.[] | {id,author:.user.login,state,commit_id,body,html_url}' \
  > "$evidence/reviews.jsonl"
gh api --paginate repos/apache/spark/issues/<number>/comments \
  --jq '.[] | {id,author:.user.login,body,html_url}' > "$evidence/comments.jsonl"
```

Query saved JSON for failing checks and current-head feedback; group required
actions by file. Take the owning repository and run/job IDs from check links.
Save each failed job's full log before extracting the first error and its setup:

```bash
gh run view <run-id> --repo <check-owner>/<check-repo> --job <job-id> --log \
  > "$evidence/job-<job-id>.log"
awk 'NR >= 120 && NR <= 180 {printf "%6d %s\n", NR, substr($0, 1, 230)}' \
  "$evidence/job-<job-id>.log"
```

Locate relevant ranges with bounded searches, then print numbered excerpts of
at most 80 lines and 240 characters per line. Keep the saved source intact;
if an excerpt is cut, inspect another targeted range before drawing conclusions.

## Push despite failing pre-push hooks

If the push fails because a **pre-push hook** fails (e.g. "Format Python code" /
Black not found), and your PR does not change Python code, skip hooks:

```bash
git push --no-verify origin <branch-name>
# After rebase:
git push --no-verify --force-with-lease origin <branch-name>
```

## Taking actions on CI failures or reviewer comments

For each CI failure or reviewer comment:

1. **Reproduce locally** (if applicable): run the failing test(s) or the
   relevant `testOnly`.
2. **Implement the change:**
   - **CI:** Fix the failing test, compile error, or style issue; add or adjust
     tests as needed.
   - **Reviewer:** Apply the requested edit (e.g. rename, use different error
     class, add a test, update doc). If the comment is a question, answer it in
     code or in a PR reply.
3. **Run relevant local tests** for the touched module so the fix is verified
   before push.
4. **Commit** with the same author and message style: `git add <files>` then
   `git commit --no-verify --author="{{you.name}} <{{you.email}}>" -m '...'`.
   For a small follow-up amend:
   `git commit --amend --no-verify --author="{{you.name}} <{{you.email}}>" --no-edit`.
5. **Rebase** if master has moved: `git fetch upstream && git rebase upstream/master`.
6. **Push:** `git push --no-verify --force-with-lease origin <branch-name>`.
7. Generate the PR comment below.

## CI triage rules

- **Handle stale/cancelled duplicate statuses deliberately.** If a newer check
  with the same name passed but an older cancelled/failing status still makes
  the PR red, verify the current head SHA. If direct rerun is unavailable, use a
  no-code empty commit to refresh checks and leave a short PR comment explaining
  the refresh.
- **If local CI wrappers are blocked, run the closest direct check you can.**
  For example, if a full CI reproduction path is blocked by the local
  environment, run the nearest local `sbt` test command for the touched module
  and say what remains unverified.
- **Rebase and retest before adding more code.** For an existing PR, first
  rebase onto current `upstream/master` and rerun the closest relevant local
  check. Do not assume the branch needs more edits until the rebased branch
  still reproduces the problem.
- **Start with the narrowest relevant local validation.** Run the smallest
  targeted `build/sbt` or `python/run-tests` command that covers the changed
  behavior first, then widen only if needed. If a broader suite fails for an
  unrelated local reason, document the scoped passing checks and call out the
  residual risk explicitly.

## PR comment content and examples

**Include (as applicable):**

- **Rebase:** e.g. "Rebased on master."
- **Changes made:** One line per logical change, e.g. "Fixed X in
  `path/to/file.scala`.", "Addressed review: use error class Y.", "Resolved
  merge conflict in Z."
- **Local tests:** Which tests were run and result, e.g. "Ran
  `./build/sbt \"sql/testOnly org.apache.spark.sql.errors.QueryExecutionErrorsSuite -- -z SPARK-xxxxx\"`,
  passed." or "Ran `sql/testOnly *QueryCompilationErrorsSuite`, all passed."
- **Closing line:** e.g. "Ready for CI." / "Ready for re-review." / "Please take
  another look."

**Examples:**

- *Rebased on master. `QueryExecutionErrorsSuite` passes locally. Ready for CI!*
- *Addressed review: renamed X to Y, added test for Z. All tests pass. Ready for another look!*
- *Fixed the failing error class assertion. Tests green locally, rebased and pushed. Back in business.*
