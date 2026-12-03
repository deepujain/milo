---
name: github-pr-review
description: >-
  Review a GitHub pull request end to end on its exact head commit: PR state,
  linked context, threads, CI check runs, workflow runs, E2E, images,
  CodeRabbit, and PR Review Advisor artifacts, plus a caller-level code trace.
  Produces a verdict and a Google-style review body with inline comments, and
  posts only when told to. Use when the user says "pr review", "review this
  PR", "re-review", or shares a GitHub PR URL for review.
---

# GitHub PR Review

## Review prompt

```text
Autonomously review the PR. Read all comments and linked context, stay within accepted scope, and resolve substantive findings. If repository budgets are exceeded, remove obsolete or redundant code/tests or refactor within scope while preserving meaningful coverage; do not weaken checks or raise limits. Follow CI and automated CodeRabbit, PR advisor reviews on each latest commit, using bounded retries. Approve when the evidence and repository rules permit. Do not request routine confirmations. If approval requires another reviewer or an action outside your authority, record the blocker without bypassing it. Do not merge unless authorized. Do not post comments.

Check CI jobs, E2E, images, CodeRabbit, and PR Advisor. Open each and read the results. If any failed, read the logs so the review comment is accurate.
```

## Defaults

- Read-only. Do not post, approve, push, rerun, or resolve threads until the user says "post it".
- Do not push to another author's branch. Report fixes as review comments.
- Never approve a stale head. Re-review after any push.

## Procedure

```text
Task Progress:
- [ ] 1. State
- [ ] 2. Context
- [ ] 3. Discussion
- [ ] 4. CI check runs
- [ ] 5. Workflow runs
- [ ] 6. E2E
- [ ] 7. PR Advisor
- [ ] 8. CodeRabbit
- [ ] 9. Code trace
- [ ] 10. Policy
- [ ] 11. Inline anchors
- [ ] 12. Would you merge it?
- [ ] 13. Verdict and draft
```

1. **State**: confirm open, not merged, not draft. Record head SHA, base, mergeable state. Stop if merged or closed; report merged_at, merged_by, approver.
2. **Context**: PR body, linked issues and PRs, commit list, diff from merge base.
3. **Discussion**: all reviews, review threads (resolved, outdated), comments. Note who made each decision. Treat author self-waivers and self-dispositions as unreviewed; judge them on merit.
4. **CI**: all check runs and commit statuses on the exact head. Count success/skipped/failed/cancelled. For cancelled, confirm a passing rerun. Confirm required status checks from branch rules.
5. **Workflows**: workflow runs on the head (CI, images, E2E qualification, rootless/Podman, docs, security, governance). Open jobs for each. Open logs for any failure.
6. **E2E**: find manually dispatched E2E runs for the head. Verify conclusion, jobs, and that the run targets this PR head (dispatch runs may show the trusted workflow SHA, not the PR head). Then run both E2E checks below.
7. **PR Advisor**: find the Advisor run for the head (it runs on a merge SHA; match by display title). Read "Require no Advisor blockers". Download specialist artifacts; read every finding (severity, path:line, impact, smallest safe fix) and E2E recommendations.

### E2E checks

**Required versus run.** Build a table with one row per Advisor-required E2E job. Take the job list from the Advisor's deterministic `requiredJobs` and add any extra recommendations. For each job, record:
- whether any dispatch selected it (the `JOBS` input in the `generate-matrix` log);
- the run link and the job's conclusion.

A job counts only if it ran its tests and finished on this head. These states do not count:
- never dispatched;
- selected but blocked before runtime (for example a `generate-matrix` or toolchain failure);
- skipped, cancelled, or never reached.

Green CI, a green Advisor gate, push-triggered runs, and manual testing do not stand in for a required job. A red job may be accepted only if the PR records why, for example the same failure reproducing on main, with a link.

**Commit-to-image chain.** Before counting a run as evidence, link each step:
- PR head SHA;
- the image build run and attempt;
- the immutable image digest;
- the digest that actually booted in the test;
- the assertions and cleanup.

A checkout SHA alone is not enough. A run that boots a prebuilt, staging, or last-good image did not test the PR. If the chain cannot be shown, report the run as unverified evidence.
8. **CodeRabbit**: status (completed vs paused) and last reviewed commit. A green "Review paused" status is not a review. Read findings and the author's disposition.
9. **Code trace**: trace changed code through all callers and consumers. Look for regressions on normal paths, not only targeted paths. Check PR-body claims against code. Check whether new tests assert the intended or the regressed behavior.
10. **Policy**: check AGENTS.md / CONTRIBUTING.md for rules that justify or reject deferrals and waivers.
11. **Inline anchors**: confirm each file:line is in the PR diff on the head. Files outside the diff go in the review body as plain text (no suggestion blocks).
12. **Would you merge it?**: Ask yourself, as the maintainer of this repository: would you merge this PR as it stands? Judge what tests cannot: scope against the issue, whether the fix sits in the right place, unrelated churn, fit with the code around it, the upkeep it adds, missing tests or docs, and overlap with other open work. Answer yes or no with the one main reason.
13. **Verdict and draft**: present verdict, evidence, and draft. Wait for "post it".

### Re-review

1. Re-run step 1. Record the new head.
2. List PR-owned commits since the last reviewed SHA, excluding merges from main: `git log --first-parent --format=%h <old>..<new>`, then `git show` each.
3. Map each prior finding to its fix. Check the fix and its new tests, including edge conditions (loop bounds, off-by-one).
4. Check replies on prior threads; unreplied threads may still be addressed in code.
5. Re-run steps 4 to 8 on the new head. Prior results do not carry over.

## Commands

```bash
R=OWNER/REPO; N=<pr>
gh api repos/$R/pulls/$N -q '"state=\(.state) merged=\(.merged) draft=\(.draft) head=\(.head.sha) mstate=\(.mergeable_state)"'

# Diff from merge base
git fetch origin main pull/$N/head:refs/review/$N
mb=$(git merge-base origin/main refs/review/$N); git diff --stat $mb refs/review/$N; git diff $mb refs/review/$N

# Reviews, threads, comments
gh api graphql -f query='query{repository(owner:"OWNER",name:"REPO"){pullRequest(number:N){reviewDecision reviews(last:30){nodes{author{login} state submittedAt commit{oid} body}} reviewThreads(first:100){nodes{isResolved isOutdated path line comments(first:20){nodes{author{login} body createdAt}}}} comments(last:40){nodes{author{login} createdAt body}}}}}'

# Check runs, statuses, workflow runs, required checks
H=<head sha>
gh api "repos/$R/commits/$H/check-runs?per_page=100" --paginate -q '.check_runs[]|"\(.conclusion // .status)\t\(.name)\t\(.html_url)"'
gh api "repos/$R/commits/$H/status" -q '.statuses[]|"\(.state)\t\(.context)\t\(.description)"'
gh api "repos/$R/actions/runs?head_sha=$H&per_page=100" -q '.workflow_runs[]|"\(.conclusion // .status)\t\(.event)\t\(.name)\t\(.id)"'
gh api "repos/$R/actions/runs/<run>/jobs?per_page=100" -q '.jobs[]|"\(.conclusion)\t\(.name)"'
gh run view <run> -R $R --job <job> --log
gh api repos/$R/rules/branches/main

# PR Review Advisor
gh api "repos/$R/actions/workflows/pr-review-advisor.yaml/runs?per_page=60" -q '.workflow_runs[]|select(.display_title|test("<N>"))|"\(.id)\t\(.conclusion)\t\(.display_title)"'
gh run download <run> -R $R -p 'pr-review-specialist-*' -D adv
for f in adv/*/*-findings.json; do jq -r '"\(.interest) head=\(.headSha[0:9]) status=\(.status)", (.findings[]?|"  [\(.severity)] \(.summary) (\(.path):\(.line))\n   impact: \(.impact)\n   fix: \(.smallestSafeFix)")' "$f"; done

# Advisor-required E2E jobs (deterministic plan) and extra recommendations
jq -r '.deterministic.requiredJobs[]|"\(.id)\ttier=\(.tier)\t\(.families|join(","))"' adv/*verification*/review-queue-context.json
jq -r '.advisor.recommendations[]?, .advisor.noAdditionalE2eReason // empty' adv/*verification*/*-e2e.json

# Every E2E dispatch for the PR, and the jobs each one selected
gh api "repos/$R/actions/workflows/e2e.yaml/runs?event=workflow_dispatch&per_page=100&created=>=<pr-created-date>" --paginate -q '.workflow_runs[]|select(.display_title|test("#<N>\\b"))|"\(.id)\t\(.conclusion // .status)\t\(.created_at)"'
gh run view <run> -R $R --log | grep -E '  JOBS: ' | sort -u
gh api "repos/$R/actions/runs/<run>/jobs?per_page=100" -q '.jobs[]|select(.conclusion!="skipped")|"\(.conclusion)\t\(.name)\t" + ([.steps[]|select(.conclusion=="failure")|.name]|join("; "))'

# Commit-to-image chain: image build run, digest, and booted digest in the E2E log or receipt
gh run view <image-build-run> -R $R --log | grep -E 'sha256:[a-f0-9]{64}' | sort -u
gh run view <e2e-run> -R $R --log | grep -E 'sha256:[a-f0-9]{64}|EXPECTED_SHA|sourceRevision' | sort -u

# Post (only after "post it"): re-check head, check em dashes, post, read back
test "$(gh api repos/$R/pulls/$N -q .head.sha)" = "$H"
python3 -c "import json;s=json.dumps(json.load(open('review.json')),ensure_ascii=False);print('emdash' if '\u2014' in s else 'ok')"
gh api -X POST repos/$R/pulls/$N/reviews --input review.json
gh api "repos/$R/pulls/$N/comments?per_page=100" -q '.[]|select(.pull_request_review_id==<id>)|"\(.path):\(.line) \(.html_url)"'
```

`review.json`: `{"commit_id": H, "event": "APPROVE|REQUEST_CHANGES|COMMENT", "body": "...", "comments": [{"path": "...", "line": n, "side": "RIGHT", "body": "..."}]}`. The per-review comments endpoint can return `line: null`; read back through `pulls/N/comments`.

## Learnings

**State and scope**
- Check state before any review work. Two of five requested PRs were already merged. GraphQL `mergeable=UNKNOWN` with `mergeStateStatus=UNKNOWN` often means merged; confirm with REST `state` and `merged`.
- When the user says "post it", post only the review most recently presented. List other unposted drafts and wait.
- Do not apply orchestration frameworks (for example starfighter) unless the user invokes them.

**Tooling**
- `gh pr view --json` with many fields can hang; prefer `gh api repos/...` REST calls.
- When worktree creation is blocked, read code with `git show <ref>:<path>` and diffs with `git diff <merge-base> <ref>`.
- macOS lacks `grep -P`, `uniq -w`, and `timeout`; use `awk -F'\t'` for tab-separated output.
- Linux-only tests skip on macOS. Report such findings as traced, not run.

**Bot evidence**
- CodeRabbit can auto-pause and still report a green status ("Review paused"). The last reviewed commit appears in its summary comment (`Reviewing files ... between <a> and <b>`).
- Advisor runs execute on a synthetic merge SHA. Confirm the PR head through `EXPECTED_HEAD_SHA` in the job log or `headSha` in the findings JSON.
- Manually dispatched E2E runs report the trusted workflow SHA as `head_sha`. Confirm the PR head through the run title, dispatch receipt, or PR comment receipt.
- A cancelled check is acceptable only if a passing rerun exists on the same head.
- Two PRs were nearly approved without most of their required E2E jobs.
  - On one, the Advisor recommended seven jobs and only one ever ran. Manual testing on a Brev Launchable used the last good staging image, because the PR had broken the image build.
  - On another, the plan required eight jobs. Every dispatch selected one job and failed before runtime on an expired toolchain artifact.
  - Fix: always compare the full required list against the jobs that actually ran.
- A push-triggered E2E that passes and records the PR head in its receipt is useful supporting evidence. It is not the trusted required job.
- Bot specialists judge the path a PR targets. They praised a fail-closed byte cap without noticing it also failed a healthy gateway's readiness check. Trace every consumer of a changed shared function, including normal paths.
- Applied bot suggestions can introduce regressions. A CodeRabbit suggestion produced false warnings for unprofiled providers in mixed plans. Re-verify each applied suggestion against the PR's stated outcome.
- New tests can encode a regression. Read what each new test asserts, not only that it passes.

**Code-trace checks**
- For new limits or caps, compare against real inputs and system bounds (for example inherited environments and the kernel exec limit), not only hostile inputs.
- For shared adapters or caches, check callers that mix item types through one instance; behavior keyed on "anything cached" misfires for uncached types.
- For wording changes, grep all docs for the old term. Drift often exists in a second file or a second paragraph.

**Waivers and dispositions**
- Check who wrote a waiver. PR text such as "<name> confirmed" may be the author approving their own deferral.
- Validate deferrals against repository rules (for example an AGENTS.md rule allowing docs deferral to a post-merge workflow). Agree or disagree explicitly in the review, and ask for a tracking issue for deferred behavior.

**Posting**
- Inline comments must target lines in the PR diff. Files outside the diff go in the body without suggestion blocks.
- Use the PR file's line numbers on the head commit, verified with `git show <head>:<path> | grep -n`.

## Verdict rules

```text
APPROVE when all hold on the exact head:
- Required status checks pass.
- PR Advisor "Require no Advisor blockers" is green, or every P0/P1 is resolved or soundly dispositioned under repository policy.
- CodeRabbit review completed on the latest commits, or the gap is noted.
- Every Advisor-required E2E job ran and finished on this head, with the commit-to-image chain shown. A red job is acceptable only if its reason is recorded, for example the same failure on main.
- Code trace finds no regression.
- As the maintainer, you would merge it as it stands.

REQUEST_CHANGES when any holds:
- Advisor P0/P1 blocker that is valid.
- Behavior regression, including fail-safe regressions on normal paths.
- Behavior contradicts the PR's stated outcome.
- As the maintainer, you would not merge it because of a defect or the wrong approach.

COMMENT when:
- Code is fine but approval waits on an external gate (E2E, another reviewer).
- Any required E2E job was never dispatched, was blocked before runtime, or lacks the commit-to-image chain.
- As the maintainer, you would not merge it yet because of scope, fit, upkeep or a missing test or doc the author can add.

Never approve a stale head. Re-review after any push.
```

## Verdict presentation (to the user, not GitHub)

```text
## Verdict: <approve | request changes | comment>

<One paragraph: what the PR does and the decisive reason.>

<Findings, each with file:line, user-visible effect, evidence, and whether it was traced or run.>

**Would I merge this as maintainer:** <yes or no>: <the one main reason>.

**Verified on `<sha>`:** <checks, Advisor, CodeRabbit, E2E with run links>

**Draft review (not posted):** <body and inline comments>
```

## Review body format

```text
Thanks for <specific thing the PR does well>. <One or two sentences on what is sound and why.>

<Verdict sentence: "LGTM." / "I'm not able to approve `<sha>` yet. <count> items below and inline.">

**Verified on `<sha>`:**

- Core CI: [passed](<run url>). <what it covers>.
- Required status checks (`<names>`): passed.
- Managed images: [passed](<run url>). <arches, agents, runtimes>.
- Self-hosted PR qualification: [passed](<run url>). <lanes run; lanes not selected>.
- E2E: [passed](<run url>). <jobs>.
- Docs: [passed](<run url>).
- Security: [code scanning](<run url>) passed.
- Governance: <growth limits, DCO, title lint, maintainer edits, installer hash> passed.
- In total, <n> succeeded, <n> skipped, <n> failed.

**Not yet satisfied:**

- PR Review Advisor: [blocked](<run url>). <n> of 9 specialists clear; <finding summary>.
- CodeRabbit: <paused at `<sha>` / review completed>.
- Advisor-required E2E: <list of required jobs>. <For each one not finished: never dispatched / blocked before runtime (step and error) / failed (link) / missing image chain.> Ask for all of them to be dispatched on the head, for red jobs to be explained or matched to main, and for each run to link head SHA, image build, digest, booted image, and assertions.

<Items outside the diff, with file:line and replacement text.>

<Next step: "Once these are addressed and Advisor is green on the new head, please re-request review.">
```

Re-review approval body:

```text
Thanks for the quick turnaround. LGTM.

`<sha>` addresses everything from the previous round:

- <finding>: <how it was fixed and what the new tests prove>.

**Verified on `<sha>`:**

- <checks list as above>

FYI: <remaining non-blocking gap>.
```

## Inline comment format

```text
Blocking (no prefix):
<What is wrong, with the exact code path.> <Why it matters: user-visible effect.> <Evidence: callers, files, lines.>

<Fix options, with code snippet if useful.>

Could you also add a test that <specific regression test>?

Optional: <suggestion that improves the change but is not required>.

Nit: <minor style or efficiency point>.

FYI: <context only, no action expected>.
```

## Style rules

```text
- Open the review body with "Thanks for ...".
- Google review language: direct, courteous, explain why, propose a fix.
- Severity labels: none (must fix), "Optional:", "Nit:", "FYI:".
- Blocking-only when the author asks (for example rsliter, #13129 and #12977): post must-fix findings and approval gates only; drop Optional, Nit, and FYI from the body and inline comments.
- Cite exact files, lines, SHAs, and run links.
- Separate verified facts from inferences; say when a finding is from code tracing and was not run.
- No em dashes.
- Do not name, @-mention, or sign as the reviewer; do not describe the reviewer's role.
- Describe only what is on GitHub; no local paths, worktrees, or unpushed work.
- Short sentences, one idea each; bullets for lists of checks.
- Plain words. No stacked nouns, chained possessives, or narrated scenarios. State the problem and the fix directly.
- Present the Google-style review in the first draft. Use the template as a checklist of required facts, not fixed wording: write each review in a natural, human voice specific to that PR, with no repeated stock headings or phrases across reviews.
```
