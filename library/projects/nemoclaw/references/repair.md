# NemoClaw open-PR repair details

Detail for [SKILL.md](../SKILL.md) §8. Gate criteria and recovery rules live in
[the lifecycle reference](issue-to-human-review.md).

## Investigate checklist

Look for **all** of these when reading an open PR:

- **CodeRabbit review comments and nitpicks** - NemoClaw PRs get automated CodeRabbit reviews. Read every finding, including nitpicks and comments outside the diff, then weigh each one against the round it costs ([check-cycle §15](../../../references/check-cycle.md#15-weigh-a-review-bot-finding-against-the-round-it-costs)). On a green head, challenge a minor or quick-win finding on its thread instead of pushing a fix.
- **PR Review Advisor discovery is mandatory and separate from normal checks** - NemoClaw publishes Advisor results from a `workflow_run`, so `gh pr checks` and `statusCheckRollup` can be fully green while the Advisor blocker gate failed. For every open PR, find the latest `<!-- nemoclaw-pr-review-advisor -->` comment, extract its Actions run and evaluated commit, compare that commit with the live `headRefOid`, and inspect the run's `Require no Advisor blockers` job. If the comment is missing, malformed, stale, pending, or failed, report that exact state and never classify the PR as healthy or Advisor-green. For a failed gate, read the specialist finding artifacts rather than relying only on the job name.
- **PR Review Advisor findings must be closed out** - Inspect every scheduled specialist and classify findings on the evaluated head/base. Repair valid in-scope findings; evidence-backed false positives, inherited failures and advisory items may need no code change. Required failed checks remain failed until their actual gate is satisfied. Evaluate E2E recommendations for applicability rather than treating every recommendation as a defect.
- **Clear the Advisor's next run before pushing** - Each push makes every specialist judge the whole change again, so repairing only the named lines brings the next instance of the same finding back a round later. Fix each finding's kind everywhere in the diff. Then read the specialist prompts on `origin/main` (`tools/pr-review-advisor/specialists/*.md`) and check the full change against each one before the single push. `npm run review:local` runs the same specialists when `PR_REVIEW_ADVISOR_API_KEY`, OpenShell and Docker are available; use it then.
- **Track Advisor and E2E separately** - Verify Advisor head/base and `Require no Advisor blockers`, then independently verify each applicable E2E run and tested identity. Self-hosted qualification is conditional, not a universal green-dashboard prerequisite. Report pending, failed, stale, missing and N/A precisely; dispatch and recommendation receipts are not test results.
- **Separate Advisor execution from its blocker decision** - The Advisor workflow can execute its specialist jobs successfully and still fail `Require no Advisor blockers`. Read that gate's log and the relevant specialist evidence. Report code/test failures separately from Advisor findings and unresolved E2E recommendations; do not summarize the whole run as "Advisor did not run" or "all tests failed."
- **Resolve E2E recommendations with exact evidence** - Classify each recommendation as required or advisory from current policy and maintainer direction, then map it to the supported catalogue and workflow inputs. Separate supported affected suites from an unavailable combined journey: when authorized and prerequisites are met, run the supported suites on the exact head while keeping the coverage gap explicit. An absent selector alone must not suppress that qualification. Required unavailable coverage still needs new coverage or an explicit maintainer disposition; unit tests and adjacent suites do not prove the missing journey. Refresh Advisor independently and verify its exact-head blocker gate; passing E2E does not clear that gate. Evidence: [#13504](https://github.com/NVIDIA/NemoClaw/pull/13504), repeated catalogue-gap stalls, passing final qualification, and the approving maintainer's explicit waiver.
- **Advisor infrastructure/model failures** - Do not repair application code for a failed reviewer protocol. Record the exact head, specialist, run/job and artifact evidence, and obtain the maintainer rerun/defer decision required by the shared upstream follow-up contract. A zero-blocker summary does not turn failed collection green. No automatic rerun or empty retrigger commit.
- **CodeRabbit pre-merge warning tables** - treat the main review body and inline review comments as actionable. Generic pre-merge warning rows, such as docstring coverage warnings on TypeScript or test-only PRs, are status signals unless CodeRabbit also posts a concrete inline/requested change. Do not add low-value docstrings just to satisfy a generic warning if it conflicts with repo style.
- **Paused CodeRabbit reviews** - after several follow-up commits, CodeRabbit may pause automatic review while its existing status remains green. Read the latest top-level CodeRabbit comment for a pause notice. When the branch is stable, post a short `@coderabbitai review` (or resume command when appropriate), wait for the fresh review, and inspect its findings before declaring the PR clear.
- **Resolved-thread latest-comment check** - do not trust `is_resolved` by itself. A bot or reviewer can add a newer actionable reply after the thread was resolved, including a finding that the first fix was incomplete. For every thread, inspect the latest comment timestamp/body; if the latest reply requests another change, reopen the work, fix it, and leave the thread resolved only after the new head is acknowledged.
- **Conflict banner** - A conflict is distinct from being behind. Resolve through permitted base integration, at most once per evaluation cycle, preserving published remote ancestry.
- **CI/CD failures** - check the checks section for failing tests or lint errors. Inspect failing logs and treat each failure as actionable, but classify scope before editing: fix in-scope regressions, narrow out-of-scope expansion, or mark external/runner approval gates as blocked/informational. A clean `gh pr checks` table can still hide required workflows that never created check runs. When branch protection or a reviewer reports missing lanes, inspect the latest commit's check suites and Actions runs for `conclusion: action_required`; list the exact workflow names and links, resolve every review thread you can, and state that a PR vetter must approve the workflows instead of claiming CI passed or creating another commit.
- **Human reviewer comments and handoff** - any requested changes from maintainers. Keep RFR, reviewer assignment/request, approval, and merge readiness distinct. Once applicable automated gates establish RFR, make the human handoff explicit: if the user has asked for a named reviewer and policy permits, request that reviewer and report that the PR is waiting on them; otherwise state the reviewer-request action and owner. Do not leave "human review pending" indistinguishable from agent repair or claim that RFR itself requested a reviewer.
- **Review bodies even when checks are green** - `gh pr checks` can report CodeRabbit/pass while fresh human `COMMENTED` reviews or older CodeRabbit review bodies still contain actionable concerns. Always inspect `gh pr view <pr> --json reviews,comments` after checking CI, especially after a push/rebase, before saying the PR is clear.
- **Informational bot comments** - comments like "Possibly related open issues" are usually just issue-linkage FYI. Do not treat them as duplicate-PR warnings unless the comment explicitly points to another open PR or asks for a change.
- **Closed duplicate / already-fixed issue state** - if the issue linked by the PR is already closed as duplicate, or reviewer/QA evidence shows the exact bug was fixed elsewhere, do not keep rebasing the branch by default. Verify the linked fix and behavior, then recommend closing the PR as superseded/covered unless maintainers explicitly want the branch as defense-in-depth.
- **Scope-check reviewer concerns** - when a reviewer raises a broader product/design concern, compare it against the issue's stated bug, repro, and expected behavior before changing code. If the PR already fixes the issue as written, prefer a short clarification comment over silently expanding the scope.
- **Workflow/config correctness** - verify permissions, trigger patterns and conditional branches, then map each scenario to its actual runtime, network, architecture and credential profile. Confirm those prerequisites before dispatch: public-provider scenarios belong in a suite with the public credential profile, and coverage requiring an unavailable environment needs an explicit gap rather than retries with the same incompatible inputs.
- **External CLI contract checks** - if the PR shells out to `openshell`, `docker`, `npm`, or another external CLI, do not stop at argv tests with a permissive mock. Verify the real subcommand shape against the tool help or parser definitions, and compare it with any known-good in-repo call sites before declaring the PR correct.
- **Onboard entrypoint budget and helper placement** - if CodeRabbit or CI flags `src/lib/onboard.ts` growth, move logic into a focused helper under `src/lib/onboard/**` and bind it through existing helper/factory patterns. Do not fight the monolith budget with comments or unrelated cleanup.
- **Fan-out budgets do not justify policy forwarding layers** - keep provider and security policy imports pointed at their canonical owner. Do not hide a direct dependency behind a one-use wrapper or re-export in an unrelated model or HTTP helper merely to lower measured fan-out. If probe token or timeout budgets change, update command documentation and add source-value parity coverage in the same PR.
- **Codebase growth guardrails** - if a rebased PR unexpectedly expands a large test or entrypoint file, compare `git diff --stat upstream/main...HEAD` before pushing. Historical conflict resolution can accidentally carry an old whole-file version. Trim the diff back to the focused change and rerun build/focused tests before repushing.
- **Documentation migrations during long-lived PRs** - when current `main` splits, renames, or replaces a documentation page touched by the PR, move the PR's guidance into the new canonical page instead of restoring or continuing to edit the obsolete path. Recheck navigation/index references, run the current docs validation, and refresh the Documentation Writer Review receipt on the resulting exact head.
- **Test-size budget guardrail** - if CI says a legacy test file exceeded its line budget, do not raise the legacy budget unless the repo maintainers explicitly want that. Move new coverage into a focused `test/*` file under the default budget, keep the legacy file at or below its existing budget, and rerun the focused tests plus build/typecheck.
- **Approval / fork-runner state** - note when checks are waiting on maintainer approval for fork workflows. NVIDIA may post a `copy-pr-bot` comment saying "This pull request requires additional validation before any workflows can run on NVIDIA's runners" with contributor/vetter links. That is a runner-approval gate, not a code defect. Do not try to fix it in code; mention it in the handoff and continue addressing CodeRabbit, human comments, conflicts, and actual CI failures.
- **Same-repository SDK package gate** - when a fork PR's source diff requires the reviewed OpenShell SDK artifact but `.github/workflows/openshell-sdk-package-pr.yaml` restricts artifact generation to branches in the upstream repository, classify the skipped package job and dependent CLI shards as a fork-boundary gate, not a product regression. Do not churn the branch or repeatedly retrigger the workflow. Record the exact dependency chain and accept a maintainer-owned replay only after confirming the stable patch ID and original authorship are preserved. If that replay is equivalent or stronger, close the fork PR as superseded without deleting its recoverable branch, and track any remaining live-environment proof on the replay.
- **Approval after a changed candidate** - Re-read qualifying approval, relevant base evidence and effective rules after every push. Do not infer approval of a new candidate solely from `reviewDecision=APPROVED`. Record the exact reviewer action needed without automatically requesting review or adding code churn.
- **Other overlapping open PRs** - if the PR touches shared hot files (`bin/nemoclaw.js`, onboarding helpers, workflow files, common tests), inspect other open PRs touching the same files so you do not miss collision context or hidden rebase pressure.

## Check-cycle map

NemoClaw's values for the shared [check-cycle economy](../../../references/check-cycle.md).
A push here restarts roughly eighty checks, image builds, CodeRabbit and the
PR Review Advisor, so every round prefers a targeted rerun or substitute
evidence over a commit. Re-verify each entry against current workflow files
when it is used; the workflows own the truth.

- **Workflow graph.** `Images / Build, Test, and Publish Managed Images` builds,
  activates and publishes the PR's managed images. Jobs in
  `E2E / Self-Hosted PR Qualification` that consume managed images (for example
  `llama.cpp on generic NVIDIA GPU` and its `select-*` job) wait on that
  publication and fail or skip when Images fails. Rerun the failed Images job;
  the waiting E2E run restarts by itself once publication succeeds, and a manual
  rerun of it is refused while it is already running. The PR Review Advisor
  publishes from a separate `workflow_run`.
- **Known flaky jobs.** `PR exact all-agent managed runtime activation (arm64)`
  fails intermittently on an OpenClaw admin-approval step while the amd64
  sibling passes on the same head. When it passed on the PR's recent heads,
  rerun its run's failed jobs once ([#13662](https://github.com/NVIDIA/NemoClaw/pull/13662)).
- **Rerun rules.** Hosted CI, Images and E2E jobs may be rerun once per
  classified flake or upstream failure. Advisor infrastructure or model failures
  follow the Advisor rule above and are not rerun automatically.
- **Secret-gated lanes.** The E2E workflow passes `TAVILY_API_KEY` only on
  default-branch push or dispatch, or for maintainer-admitted candidates, so
  authenticated Tavily checks (Deep Agents check 09) cannot pass on an ordinary
  PR. Substitute evidence is a standalone run of the same check on the exact
  head with `NEMOCLAW_E2E_TAVILY_AUTHENTICATED=1` and redacted logs; the
  post-merge push runs it for real.
- **Local gates.** Run the repository hooks, never `--no-verify`. Test files
  are budgeted at 1500 lines and budgets are not raised: fold cases into
  `it.each` tables or move coverage into a focused new test file. The PR
  session report must pass `tools/ci/pr-session-report.rs`; run it in a
  `rust:1-slim` container when rustc is absent, mounting a directory the
  container runtime shares (on Colima, not `/tmp`). A session that only
  publishes the PR marks every report row unavailable, which is the template's
  intended state.
- **Live E2E recipe.** Run one registry target with
  `npx tsx tools/e2e/live-vitest-invocation.mts run --test-path test/e2e/live/registry-targets.test.ts --selector "^<target-id>:"`
  and set `TARGET_ID`, `E2E_TARGET_ID`, `E2E_ARTIFACT_DIR`, `NEMOCLAW_CLI_BIN`,
  `NEMOCLAW_RUN_LIVE_E2E=1`, `NEMOCLAW_E2E_USE_HOSTED_INFERENCE=1`,
  `NEMOCLAW_GATEWAY_RUNTIME=docker`, `NEMOCLAW_E2E_EXPECTED_SHA`, an empty
  `NEMOCLAW_E2E_RISK_SIGNAL_EXPECTED_SHA` outside the risk shard, and
  `E2E_WORKLOAD_SOURCE=managed-image` (a base-image override is not consulted
  for managed images). Use the public `integrate.api.nvidia.com` endpoint with a
  personal build key. Preflight each candidate model with that key first:
  availability differs per key organization, and the largest model is often
  overloaded, so pick one that answers reliably.
- **Remote host.** Brev instances are reached with `brev exec` and `brev copy`
  when SSH is blocked by organization policy; logins expire often, so check
  them before each batch. Report hourly cost and ask about teardown at handoff.

## Departed-PR reconciliation

At the start of every repeated sweep, reconcile the previous/recent authored PR
set with the current open set. A PR that disappeared from the open list must
never disappear from the report silently:

- Query its exact `state`, `mergedAt`, `closedAt`, final comments, reviews, and
  timeline. Do not infer that it merged merely because it is no longer open.
- If it merged, record the merge and capture a new testing, design, review, or
  workflow pattern only when the evidence is genuinely reusable.
- If it closed without merge, determine why: duplicate/already fixed,
  superseded by a replacement PR, invalid or expanded scope, policy/signature
  failure, unresolved CI/review issue, or abandonment. Inspect the linked issue,
  overlapping PRs, and replacement commit before drawing the conclusion.
- State whether the contribution survived elsewhere. When a maintainer
  replacement preserves the contributor's authored commit, distinguish that
  from a direct merge while crediting the resulting merged fix accurately.
- Turn an evidence-backed closure lesson into the smallest durable update at
  the correct place in this skill, validate it, commit it, and push the skill
  repository. Do not overfit the skill to one unexplained closure; if there is
  no reusable lesson, report `no skill change needed` and the reason.
- Include a short departed-PR reconciliation table before the open-PR sweep
  table whenever any PR merged or closed since the previous sweep.

## Queue-health gate classification

- A `copy-pr-bot` or NVIDIA runner-validation gate that has been identified and
  accurately surfaced is not, by itself, a reason to keep the authored queue
  below the live target. Continue replenishment after all contributor-actionable CI,
  review, conflict, signature, scope, and evidence work on the existing PRs is
  complete. Do not claim gated workflows are green; record them as awaiting
  maintainer validation.
- A failed optional or advisory infrastructure lane does not make the queue
  unhealthy when the aggregate/primary review explicitly reports no blocker,
  the failure is not caused by PR code, the contributor cannot rerun it, and
  the condition has already been surfaced. Record it accurately and continue
  replenishment; never describe the PR as fully green.
- A surfaced maintainer-only review or workflow gate on one PR does not freeze
  unrelated replenishment when all source CI is green, the published review
  contains no code finding, and no contributor action can produce the missing
  evidence. Keep that PR marked `blocked: maintainer gate`, count it in the open
  total, and continue selecting independent work. Do not rerun broad workflows
  or claim the blocked PR is merge-ready.
- A below-target sweep may finish without restoring the live target only when
  discovery found no qualified collision-free, evidence-backed candidate or a
  concrete repository-policy, queue-health, or environment blocker prevents
  safe execution. Record the candidates checked and the exact blocker; a
  surfaced runner-approval gate or `no open PRs` is never sufficient by itself.

## Completion comment style

If `gh` auth is broken or unavailable, provide the comment as plain text in chat for the user to copy-paste onto the PR. Keep it brief, casual, and human. A touch of humor is welcome.

**Use shell-safe comment bodies.** Prefer plain single-quoted text without backticks, `$()`, or other shell interpolation inside `gh pr comment --body ...`, or write the body to a file first. Do not let command substitution garble the comment or accidentally execute local commands.

Use an allowed completion comment to tell reviewers only the material final result, what changed since their last look when relevant, and the validation that makes the latest commit actionable. Do not dump local-only environment problems, agent-shell auth quirks, worktree setup oddities, unrelated test failures, or intermediate repair history into a PR comment unless a durable blocker requires reviewer action.

**Style rules for PR comments:**
- 2-4 sentences max. No walls of text.
- Sound like a human, not a changelog.
- Before posting a PR comment or review reply, run the final text through the Starfighter `humanizer` skill and preserve the same issue number, commands, and test evidence.
- A little humor is fine ("should be good to go", "back in business", etc.)
- Keep the comment reviewer-facing: summarize only the material final change, the relevant passing validation, and the precise human action now possible. Save intermediate progress and unrelated local failures for the private task receipt or chat handoff, not the GitHub comment.
- Do not narrate reviewer ownership in the comment. Avoid phrases like "maintainer-requested", "reviewer-requested", "per review", or "addressed X's feedback" unless the reviewer explicitly asked for public attribution. Just state the change directly.
- Do not write `Ready for human review` or an equivalent standalone readiness
  announcement. Let the requested reviewer and concrete evidence carry that
  meaning.

**Example shape:**

*Users could hit <failure and impact>. This change fixes <owning behavior> while
preserving <important compatibility>. Latest-commit CI, CodeRabbit, Advisor,
<focused tests>, and <applicable E2E> passed. <Optional: the remaining failed
lane is reproduced on current main and does not exercise this diff.>*

## Post-push follow-up

**Delayed CI follow-up after push.** GitHub checks, CodeRabbit, and NVIDIA runner gates can complete several minutes after the push. After every PR create, rebase, force-push, or follow-up commit:
- run `gh pr checks <pr> --repo NVIDIA/NemoClaw` and `gh pr view <pr> --repo NVIDIA/NemoClaw --json reviews,comments,mergeStateStatus,statusCheckRollup`
- if anything is pending, queued, or waiting on CodeRabbit, wait/poll when practical before final status
- if CodeRabbit was green before the push but becomes pending on the new head, treat the PR as still under review until that new CodeRabbit run posts a terminal result and no fresh actionable review appears
- if the user requested a follow-up and an automation/scheduler tool is available, create a delayed follow-up to re-check the same PR and take necessary action without asking the user again
- without an authorized schedule, say in the private user handoff that the PR is `rerunning` and name the checks that still need follow-up; do not publish that intermediate state as a PR comment
- when a delayed check later fails, repeat the full scope-aware CI failure loop rather than only reporting the failure

**React to handled review comments.** When a specific CodeRabbit, bot, or human review comment is clearly fixed on the current branch head, add a lightweight reaction on that comment so the user and reviewers can spot handled feedback quickly:
- prefer `rocket` for fixed and pushed
- `heart` is also acceptable when the user asked for that convention
- only react after the fix is actually present on the current branch head; never use reactions as placeholders for planned work
