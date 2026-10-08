---
name: nemoclaw-pr-contribution
description: >-
  Contribute PRs to NVIDIA/NemoClaw (OpenClaw plugin for OpenShell). Pick an
  issue, implement, prepare branch/commit/PR with sign-off, or sweep existing
  NemoClaw PRs/MRs through CI/review feedback. Use when the user wants to
  contribute to NemoClaw, pick a NemoClaw issue, do a NemoClaw PR, sweep open
  NemoClaw PRs/MRs, says "follow the NemoClaw PR recipe", "next issue for
  NemoClaw", "deep batch", or uses the one-word trigger "sweep" when the
  active repo/thread context identifies NemoClaw.
---

# NemoClaw PR Contribution Recipe

## Branch routing

This adapter covers the `main` contribution line. For an explicit `v1` branch,
v1 PR, or `nemoclaw-v1` request, read [the v1 adapter](../nemoclaw-v1/SKILL.md)
and execute that adapter instead of this recipe's main-specific commands.
Refresh a PR's actual base before routing. Both lines share the repository's
authored-open limit; selecting v1 does not create extra slots. An unspecified
NemoClaw request retains this adapter's scope unless the active user context
explicitly selects v1. Do not run both adapters for the same PR.

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

For the complete issue-or-Slack-thread workflow through human-review handoff,
including separate draft-exit and human-review gates, exact-head evidence, and the
final readiness matrix, read
[`references/issue-to-human-review.md`](references/issue-to-human-review.md).

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.

Before acting, read [references/upstream-skills.md](references/upstream-skills.md)
and the current public instructions in the NemoClaw checkout. Pulsar owns sweep
orchestration and queue policy; NemoClaw's public skills own the repository
stage being executed. Current NemoClaw policy takes precedence over duplicated
commands or examples in this recipe.

For every sweep and replenishment slot, create or refresh the shared durable
decision and verification receipt. A queue slot counts only once its
independently validated PR is open.

When the user asks to contribute a PR to NemoClaw, pick the next issue, or "follow the recipe", do the following in order. **Before making any code changes:** set upstream if needed, switch to main, pull from upstream, create the new branch; **then** implement the fix.

**Repo:** [NVIDIA/NemoClaw](https://github.com/NVIDIA/NemoClaw) - open source stack for running OpenClaw always-on assistants safely with OpenShell. Apache-2.0. Contributions require **signed-off commits** (`git commit -s`) and **verified (SSH-signed) commits** (`-S`).

**Git commands:** The agent **must** run all git commands directly via the integrated terminal. **CRITICAL:** Before executing or suggesting any sync, checkout, or commit, the agent must run `git status` and `git branch` silently to verify the current state. If the local state already matches the target (e.g., already on the correct branch, already up to date with upstream/main), **skip the command and proceed immediately to the next step.** Never use platform-specific sync widgets if terminal access is available. Use explicit `-m` messages and the current upstream hook/validation contract; do not bypass hooks by default. Apply permission behavior through the selected runtime adapter.

## Upstream project skills

This repository ships its own agent skills. Read the one for the current area
from the default branch before applying this adapter. Priority is upstream
skill, then this adapter, then Pulsar common: where the upstream skill is
stricter or more specific it wins, and this adapter adds only Pulsar deltas.
Maintainer skills explain labels, routing and review expectations; reading them
does not grant authority for maintainer-owned decisions. A platform banner that
says “maintainer approval” does not prohibit routine CI execution approval when
the current task authorizes it and the authenticated account has the required
access. Apply the shared [workflow-gate procedure](../../references/pr-lifecycle.md#resolve-workflow-gates-before-escalating).
No project skill authorizes a write the current Pulsar command does not allow.

- **Triage:** `.agents/skills/nemoclaw-maintainer-cross-issue-sweep` (overlap check), `.agents/skills/nemoclaw-maintainer-triage`, `.agents/skills/nemoclaw-maintainer-verify-stale` (maintainer, meaning only)
- **Research and plan:** `.agents/skills/nemoclaw-contributor-onboard`, `.agents/skills/nemoclaw-contributor-plan-issue`
- **Implement and test:** `.agents/skills/nemoclaw-contributor-implement-issue`, `.agents/skills/nemoclaw-contributor-update-docs`, `.agents/skills/nemoclaw-contributor-update-dependencies`
- **PR and publish:** `.agents/skills/nemoclaw-contributor-create-pr`
- **CI and repair:** `.agents/skills/nemoclaw-maintainer-classify-ci-failure`, `.agents/skills/nemoclaw-maintainer-fix-e2e-failures`, `.agents/skills/nemoclaw-maintainer-audit-e2e-assertions`
- **Review:** `.agents/skills/nemoclaw-maintainer-security-code-review`, `.agents/skills/nemoclaw-maintainer-find-review-pr` (maintainer, meaning only). When Pulsar reviews someone else's PR for the user, a NemoClaw maintainer, these are the review policy: follow [references/peer-review.md](references/peer-review.md).
- **Product:** `.agents/skills/nemoclaw-user-guide`, `.agents/skills/nemoclaw-skills-guide`

## Shared execution guardrails

Apply the shared [execution guardrails](../../references/execution-guardrails.md). Project deltas:

- **Docs-only discipline.** If the issue or reviewer frames the work as documentation, onboarding copy, or docs UX, keep the PR docs-only unless a maintainer explicitly asks for runtime behavior. Do not add source, manifest, config, onboarding prompt, or test changes to "prove" a docs clarification. If code behavior looks wrong, call it out as a separate follow-up instead of expanding the PR.
- **Test scope discipline.** Tests are required for behavior changes, but they are not a license to expand the PR. Do not add tests to docs-only or copy/UX-only changes unless the repo has an explicit docs-test lane or a maintainer asks. Avoid brittle tests that grep markdown wording just to justify a docs change. If extra tests cause CI failures outside the issue scope, narrow or remove those tests instead of debugging accidental scope creep.
- **CI failure discipline.** Treat failing CI as a real failure to investigate and fix, but first check whether the failing files or behavior belong to the PR's intended scope. If CI fails because the PR drifted into source/tests/runtime changes that the issue did not need, narrow the PR back to scope instead of debugging the extra work.
- **Goal-driven execution.** Work in a tight verify loop: identify the concrete failure, implement the smallest fix, run the narrowest relevant validation first, then widen if needed. For open PR work, follow: inspect comments/checks/conflicts -> collect and classify -> fix -> integrate base only when permitted -> validate -> guarded push -> re-read checks/reviews. Keep routine analysis, repair, retry, rerun, and recovery progress off the PR. Public communication is a completion receipt, not a work log.
- **Goal-gated PR communication.** Do not post a top-level PR status comment while the defined repair or readiness goal is still in progress. Work silently until one unchanged latest PR commit satisfies the requested goal, including current CI, terminal CodeRabbit, exact-head PR Review Advisor, required checks, signatures/conflicts, and applicable E2E evidence. Then post at most one concise comment, and only when it conveys a material result or change that helps a reviewer act. Do not post per-commit validation summaries, repeated check matrices, transient infrastructure diagnoses, "still working" notes, rerun notices, or RFR/RFM announcements. Before completion, communicate only when a specific reviewer thread requires an answer, a human decision or permission is required, a durable external blocker needs human action, or the user explicitly asks for a post. A bare automation command such as `@coderabbitai review` is allowed only when the stable latest commit needs it to obtain a required terminal review; do not pair it with narrative progress commentary.
- **One durable top-level receipt.** Before posting, find the author's existing
  top-level status/evidence comment. Update that comment instead of adding a new
  one, and delete obsolete bare bot-trigger comments only when cleanup is
  authorized. The final paragraph explains the customer problem, the owning
  fix, meaningful latest-commit checks, and any accepted external exception.
  Do not paste the readiness matrix, narrate the repair history, or append the
  sentence `Ready for human review`; the reviewer request and evidence already
  express that state.

**Workflow order (do in this sequence):**
0. **Recent merged PR scan** - Before picking a new issue, scan the latest 10 merged NemoClaw PRs from other contributors and extract current repo practices (§2.0).
1. **Sync / rebase** - Keep local code latest: fetch upstream, checkout main, pull. Do this before creating your branch or making any code changes.
2. **Create branch** - From the updated main, create the feature branch (e.g. `fix/NNNNN-short-description`). No code changes before the branch exists.
3. **Implement** - Make only the changes needed for the issue (§4).
4. **Build locally** - If the project has a build step (e.g. `npm run build`), run it so the change compiles.
5. **Add unit tests** - When the change introduces or modifies logic that should be covered, add or extend tests. When existing tests cover the behavior you changed, update their expectations so they match the new behavior.
6. **Run unit tests** - Run the test suite (e.g. `npm test`). Fix any failures before committing.
7. **Commit and push** - Run `git commit` and `git push` directly with the correct flags (§5, §6).

## 1. Set upstream (one-time per clone)

If the user cloned from their fork, add NVIDIA as upstream:

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
git remote add upstream https://github.com/NVIDIA/NemoClaw.git
# or: git remote add upstream git@github.com:NVIDIA/NemoClaw.git
git fetch upstream
```

## 1.1 Set up SSH commit signing (one-time per machine)

NVIDIA/NemoClaw requires verified commit signatures (branch protection rule). Use SSH signing with the existing GitHub SSH key:

```bash
# Use SSH for commit signing
git config --global gpg.format ssh
git config --global user.signingkey /Users/dejain/.ssh/id_ed25519.pub
git config --global commit.gpgsign true

# Set up local signature verification
echo "deepujain@gmail.com $(cat ~/.ssh/id_ed25519.pub)" > ~/.ssh/allowed_signers
git config --global gpg.ssh.allowedSignersFile /Users/dejain/.ssh/allowed_signers
```

The same SSH key must also be registered as a **Signing Key** on GitHub (not just Authentication): [https://github.com/settings/ssh/new](https://github.com/settings/ssh/new) with **Key type = Signing Key**.

Once `commit.gpgsign` is `true`, all commits (including `git rebase --continue`) are automatically signed. The `-S` flag in commit commands below is explicit but redundant when the global setting is on.

## 2. Pick an issue

- **Apply the public priority lanes in order.** Explicit user or maintainer
  assignments come first. Then follow NemoClaw's current published daily flow:
  QA test blockers, QA bugs, accepted current-sprint or current-release work,
  ready PR reviews, and existing work in progress. Existing assigned work that
  already has a PR belongs in maintenance or review; it is not a new
  replenishment candidate.
- **Use GitHub Project fields for ranking.** Treat the Project `Priority` field
  as the priority source of truth and the Project `Status` field as the workflow
  source of truth. Labels help route issues but do not reproduce the exact
  daily QA set. Never infer that set from broad labels alone.
- **Read the maintainer triage policy for context.** In the current checkout or
  on GitHub, read `.agents/skills/nemoclaw-maintainer-policies/references/`
  `daily-flow.md`, `workflow-policy.md`, `triage-instructions.md` and
  `label-taxonomy.json` to interpret lanes, labels, Priority and Status the way
  maintainers apply them. This is read-only context: never set Issue Type,
  labels, Project fields or triage comments, and never run
  `nemoclaw-maintainer-triage` as a contributor.
- **First run the recent merged contributor scan (§2.0).** Do not start a new issue from stale mental models; NemoClaw changes quickly, especially around onboarding, installer, policy, E2E, and migrated TypeScript paths.
- Prefer well-scoped issues from [NVIDIA/NemoClaw issues](https://github.com/NVIDIA/NemoClaw/issues).
- **Rank within a lane by public priority and release proximity.** After an issue
  passes every ownership, scope, overlap, linked-development, evidence, and
  environment gate, prefer stronger Project priority and then work accepted for
  the current or next planned release. Verify live Project or milestone state
  rather than inferring intent from age, labels, or issue wording. Ranking never
  overrides a hard gate or justifies speculative scope.
- **Prefer `gh` for issue and PR discovery.** Run `gh auth status` first. If auth is healthy, use:
  - `gh issue list --repo NVIDIA/NemoClaw --state open --limit 100`
  - `gh issue view <number> --repo NVIDIA/NemoClaw`
  - `gh pr list --repo NVIDIA/NemoClaw --author deepujain --state open`
- **Fallback when `gh` is unavailable or unauthenticated:** use web fetch on the GitHub issues and PR list pages, then fetch individual issue pages for details.
- **Read the full issue before choosing it.** Check the issue body, comments, linked PRs, referenced commits, and any maintainer guidance.
- **Treat scope labels as hard gates.** Do not branch, edit, or open a PR for an issue labeled `needs: triage`, `needs: design`, or `needs: unblock` until a maintainer removes the gate or explicitly approves the proposed scope and direction. A clear reproduction or seemingly obvious patch does not override the label.
- **Do not pick an issue that already has an active PR** unless the user explicitly asks you to work on that existing PR. If the issue timeline or linked development shows an open PR for the same fix direction, skip the issue.
- **Reject externally gated candidates before assignment.** Enumerate every
  prerequisite needed for the candidate's own focused and repository
  validation to pass. If clean implementation, validation, publication, or
  review readiness depends on one or more unmerged fixes already owned by
  another contributor, do not assign or start the issue. Record the dependency
  PRs and owners, then choose an independent candidate. Do not duplicate their
  changes, weaken the new candidate's validation, or treat a locally complete
  but dependency-failing branch as a usable replenishment slot.
- **Search beyond the issue number.** Before starting, search PRs by issue number, issue title keywords, error text, and touched subsystem/file names. A PR may already exist without mentioning the issue number directly.
- **Repeat the collision search immediately before the first push or PR creation.** Long builds, full test matrices, and review preparation can give another contributor time to publish the same fix after the initial screen. Fetch upstream, search open PRs again by issue number, title/error text, and affected files, and stop without pushing when new work now owns the issue. Prefer the existing PR when it has equal or stronger coverage.
- **Audit merged and closed replacement work, not only open PRs.** An issue can remain open after the exact fix merged when the earlier PR used `Refs #NNNN` instead of `Fixes #NNNN`. Search merged and closed PRs, referenced commits, and current `main`; compare the reported behavior and acceptance criteria against the shipped implementation before treating the open issue as available. If current `main` already contains the fix, skip the issue and record the stale linkage instead of opening a duplicate PR.
- **A PR-limit closure does not release claimed work.** If a contributor's exact implementation was closed automatically only because they exceeded the repository's open-PR limit, treat the issue as still claimed while their source branch, signed commit, and demonstrated intent remain available. Do not recreate their completed patch under another account merely because the bot closed the PR; wait for the author to reopen after reducing their queue or for a maintainer to explicitly invite replacement work.
- **Treat maintainer design feedback as binding.** If issue or PR discussion says an approach is wrong for NemoClaw, do not re-open that approach in a fresh PR.
- **Check existing open PRs** to avoid collisions. Avoid issues that touch the same files or areas as the user's existing open PRs.
- **Check all open PRs that touch the same hot files, not just the issue number or the user's PR list.** For NemoClaw, files like `bin/nemoclaw.js`, `bin/lib/onboard.js`, workflow files, and core tests often have multiple concurrent PRs. Before picking an issue or declaring a PR "clear", search open PRs by file path / subsystem and note overlapping work.
- Fetch issue details if needed to confirm scope.

### 2.1 Deep batch mode

When the user says **"deep batch"**, "pick 10 good solid issues", or asks for a batch of substantial NemoClaw PRs:

- Default to **10 issues** unless the user gives a different count.
- Prefer meaningful product/runtime work over tiny cleanup: CLI behavior, onboarding flows, installer/preflight failures, inference/provider behavior, policy/security posture, workflow correctness, E2E/runtime reliability, performance, or testable bug fixes.
- Avoid typo-only, copy-only, docs-only, label cleanup, trivial dependency bumps, and small test-only issues unless the user explicitly asks for small tickets or the issue is a blocker for a larger flow.
- Do the full issue-overlap screen for every candidate before coding: issue comments, linked PRs, referenced commits, assignees, maintainer comments, open PRs by issue number, open PRs by title keywords, and open PRs touching the same hot files.
- Rank candidates by merge probability and impact. Prefer issues with clear repro/expected behavior, maintainable scope, and a validation path you can actually run locally.
- Run the full PR recipe for each selected issue independently: sync from upstream, branch from current `main`, implement surgically, validate with focused and broad checks, create a signed commit, push, open the PR, then inspect CI/reviews and act on early feedback.
- If the batch cannot finish in one session, do not switch to vague status. Report an exact table with each candidate as `PR opened`, `in progress`, `skipped with reason`, or `not started yet`, plus the next concrete action.

## 2.0 Recent merged contributor scan

Before picking or implementing a new issue, scan the latest merged PRs from other contributors so the fix follows the current repo shape, tools, and validation standard. This is a quick calibration step, not an excuse to copy unrelated code.

Use `gh` when authenticated:

```bash
gh pr list --repo NVIDIA/NemoClaw --state merged --limit 30 \
  --json number,title,author,mergedAt,headRefName,url \
  --jq '[.[] | select(.author.login != "deepujain")][0:10]'
```

For each of the 10 PRs, inspect files, PR body, review feedback, and comments:

```bash
gh pr view <number> --repo NVIDIA/NemoClaw \
  --json number,title,author,mergedAt,body,files,reviews,comments
```

If the PR touches the same subsystem as the issue candidate, also inspect the diff:

```bash
gh pr diff <number> --repo NVIDIA/NemoClaw --patch
```

Extract these learnings before selecting the final issue:

- **Current file locations.** Watch for recent migrations such as inference helpers under `src/lib/inference/**`, onboard support under `src/lib/onboard/**`, and session state under `src/lib/state/**`. Do not edit old migrated paths unless the current tree still uses them.
- **Validation commands by area.** Borrow the latest relevant validation from merged PRs, not just the generic test suite.
- **Design patterns.** Prefer shared helpers and constants that recent PRs introduced, especially for installer messages, PATH refresh, policy mirroring, gateway/dashboard state, provider credential envs, and E2E job registration.
- **Reviewer expectations.** Treat recent CodeRabbit and human review fixes as living style guidance: no duplicate helper logic, no hardcoded stale paths, ambient `PATH` should be preserved in tests, security-sensitive policy/build-context changes need explicit assertions, and workflow changes need static tests.
- **Scope discipline.** If a recent merged PR already solved the issue candidate or moved the subsystem in a conflicting direction, skip that issue or work on the existing PR instead.
- **Testing strategy by subsystem.** Record the exact test pattern used by recent merged PRs in the same area: shell syntax/lint for E2E scripts, argv-contract tests for external CLI calls, focused vitest plus typecheck for TS helpers, docs-to-skills plus docs build for docs, and selective E2E when onboard/sandbox/runtime behavior changed.
- **PR description shape.** Notice how merged PRs explain before/after behavior, issue linkage, changed areas, verification, and known gaps. Mirror that structure in the new PR body.
- **Review-response pattern.** When merged PRs addressed CodeRabbit or human comments, they usually pushed a targeted fix, mapped the finding to the commit or test that covers it, and kept any follow-up comment short. Use that pattern.
- **Quality-gate template shape.** Recent project-member merges use the full NemoClaw template, not a short custom body: Type of Change, Quality Gates, DGX Station Hardware Evidence, Verification, sensitive-path review state, skipped/missing CI justification, Verified signatures, and Signed-off-by.
- **PR Review Advisor pattern.** Treat `github-actions` PR Review Advisor comments as review input alongside CodeRabbit and humans. Valid findings get a focused fix plus commit/test evidence; false positives or intentional scope boundaries get a concise evidence-backed explanation.

Recent merged PR scan output should influence the work plan and PR body. Mention only the relevant borrowed pattern or validation in the PR, not the whole scan.

## 3. Sync and create branch (before any code changes)

**Do this before making any fixes.** Switch to main, update from upstream, then create the feature branch.

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
git fetch upstream
git checkout main
git pull upstream main
git checkout -b fix/NNNNN-short-description
```

If there are uncommitted changes: `git stash push -m "description"` then run the commands above, then `git stash pop` after creating the new branch.

## 4. Implement (only after the new branch exists)

- Make only the changes needed for the issue.
- NemoClaw uses TypeScript/JavaScript, Python (blueprint), and Shell. Follow existing style and the project's `.editorconfig` if present.
- **Tests:** Run the project test suite (§4.1) after making changes. When your change affects behavior that is already covered by tests (e.g. a mapping or CLI output), **update the test expectations** so they match the new behavior. Add or extend tests when the change introduces or modifies logic that should be covered (e.g. new helper, changed config). Do not leave tests failing or outdated; fix or add tests as part of the same PR.
- Optionally run the installer or smoke steps in a supported environment (e.g. `./install.sh`); project is alpha and may have rough edges.
- **Do not rely on code reading or AI intuition alone.** If the issue is runtime-, environment-, install-, networking-, container-, onboarding-, or integration-sensitive, gather real execution evidence in a matching local or scripted environment before opening or updating a PR.
- **Validate the documented user journey.** For changes that affect installation, onboarding, connection, inference, lifecycle, or recovery, exercise the relevant documented user journey in addition to focused tests. If the required environment is unavailable, state the exact untested boundary in the PR instead of claiming complete validation.

## 4.1 Build and test locally (before push or PR)

**Run these from the repo root before committing or opening a PR** so the change compiles and tests pass.

**Build** (if you touched TypeScript in `nemoclaw/`):

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
cd nemoclaw && npm install --ignore-scripts && npm run build && cd ..
```

**Test** (always run before push/PR):

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
npm test
```

This runs `node --test test/*.test.js`. Fix any build or test failures before committing (§5).

Do not run `npm run build:cli` and tests that import `dist/**` in parallel. Many
NemoClaw tests import compiled files from `dist`, so the build must finish before
the focused Vitest command starts; otherwise the test can fail on a missing
compiled module even when the code is fine.

After TS migration or source-shape refactors, stale untracked generated files in
`dist` can shadow the freshly generated directory declarations. Example:
`dist/lib/deploy.d.ts` can take precedence over `dist/lib/deploy/index.d.ts` and
produce impossible typecheck errors in unrelated tests. If typecheck complains
about a type that the rebuilt source/declaration clearly contains, check for
untracked stale sibling files with `git ls-files` and `git status --short` before
editing source. Remove only untracked stale generated artifacts, rebuild with
`npm run build:cli`, then rerun `npm run typecheck:cli`.

If the full suite reproduces **pre-existing unrelated failures** in the current environment, do not pretend the suite is green. Record the exact failing files/tests, run the narrowest relevant local validation for the changed area (for example `npx vitest run test/cli.test.js`), and call out both the scoped passing check and the unrelated failures in the PR body.

For environment-sensitive fixes, the narrowest relevant validation is often **not enough by itself**. Add at least one realistic check that exercises the reported workflow, such as:
- installer/docs change: run the documented command or smoke script
- onboarding/session bug: run the relevant onboard or resume flow
- container/runtime bug: run the affected shell script or e2e/smoke scenario
- network/policy bug: run the policy or gateway test that reproduces the behavior
- external CLI integration bug: verify the real subcommand contract before trusting a mock. Check the actual tool help/schema (`<tool> --help`, subcommand help, clap/argparse definitions) or compare against a known-good in-repo call site. If the test double only records argv and exits `0`, treat that as arg-construction coverage, not proof that the real CLI accepts the invocation.

If you cannot produce real-environment evidence, say so plainly and do not present the PR as validated.

Use the recent merged PR scan (§2.0) to choose extra validation for the touched area:

- **TypeScript CLI / onboard / inference:** `npm run build:cli`, `npm run typecheck:cli`, focused `npx vitest run ...`, and `npm run source-shape:check` when paths/import layout changed.
- **Inference model-menu refreshes:** preserve explicit default-route invariants such as `DEFAULT_CLOUD_MODEL`, even when the featured menu order changes. Tests should assert the intended default/fallback model, not blindly follow the first refreshed menu entry.
- **Compiled package-contract tests:** if a test constructs paths into `dist/lib/**` or imports compiled output, place it under `test/package-contract/**` and run `npm run build:cli` before that focused Vitest command. Top-level `test/**` and `src/**` tests should use source boundaries unless the current repo has an explicit exception.
- **Package-contract refactor evidence stays behavioral.** NemoClaw's zero source-shape budget rejects tests that instrument generated CommonJS modules or assert that old source text is absent. Prove shared-boundary refactors through observable behavior at every built public entrypoint, pair that with focused parser/contract cases for malformed inputs, and rely on the production diff plus source-shape guardrail to show the duplicate implementation was removed.
- **Changed test conditional guard:** current CI rejects PRs that increase `if (` counts in changed test files. Keep new or modified tests linear: split cases, use data tables, helpers without new branch statements, or `it.skipIf` / `it.runIf` for environment gates. When this guard fails, run `npm run test-conditionals:scan -- --top 25`, remove the added conditionals from touched tests, and rerun focused tests plus `npm run lint`.
- **Generated-script test isolation:** when a unit test executes a generated shell script, redirect every absolute runtime path into the test fixture, not only the primary output path. Audit secondary config, state, cache, lock, and permission-normalization paths so the test cannot read or mutate `/sandbox`, a developer machine, or shared CI state. Keep separate assertions for the production literals so isolation does not weaken the path contract.
- **Core `src/lib/onboard.ts` changes:** avoid growing the entrypoint; extract new logic into `src/lib/onboard/**` helpers, add focused unit tests for the helper, and run onboarding/provider state-handoff tests. If the change crosses provider selection, resume, or inference setup, run or explicitly justify skipping the relevant onboard E2E subset.
- **External CLI integration (`openshell`, `docker`, `kubectl`, `npm`, `ollama`):** assert exact argv shape in tests and verify the real CLI contract against help/parser definitions or an existing known-good call site. A mock that only records `$@` is not proof the real CLI accepts trailing commands or flags.
- **Runtime monkey patches / upstream-shape patches:** make the patch fail closed for truly unknown shapes, but also detect when upstream already contains the desired behavior and return an idempotent "already applied" result. Do not rely only on a NemoClaw marker comment or exact full-block match; add a regression test for the upstream-fixed shape.
- **Background watchers / subprocess loops:** cover timeout, retry, and transient-failure behavior. Do not mark a request permanently handled after a timeout unless the runtime contract proves that is safe.
- **Subprocess termination requires observed exit.** A successful `SIGTERM`/`SIGKILL` request, child `error` event, or elapsed timeout does not prove the child was reaped; only observed `exit` does. Do not discard the only `ChildProcess` handle until exit is confirmed. If bounded cleanup expires or process control errors, return a distinct recoverable state that retains the handle and original failure, and test both no-event and error-event paths.
- **Never retry a failed close by descriptor number.** POSIX close can consume the original descriptor before reporting failure, allowing that integer to be reused concurrently. Record the first non-`EBADF` error, continue closing each other originally owned descriptor once, and do not probe or retry the failed integer. Fault-injection tests should perform the real close before throwing so they model this ambiguity without leaking a test descriptor.
- **Runtime health probes:** validate response shape and protocol semantics, not only HTTP status. Add regression tests for invalid bodies and valid edge cases.
- **Formatting-sensitive changes:** `npm run format:check -- <files>` or the repo's current formatter check from recent merged PRs.
- **Installer scripts:** `bash -n scripts/install.sh`, focused installer/preflight tests, and copy-paste validation for any documented shell one-liner.
- **E2E shell scripts:** `bash -n test/e2e/<script>.sh`, `shellcheck test/e2e/<script>.sh` when available, `git diff --check`, `test/validate-e2e-coverage.test.ts`, and a selective E2E job when the PR changes nightly coverage or real sandbox flows.
- **E2E parity before publication:** when a live E2E scenario changes, update its mapped fast test in the same commit and run `npx tsx scripts/checks/e2e-mock-parity.mts --base origin/main --head HEAD` before the first push. A live-test-only change can pass focused E2E semantics while the PR shard still rejects the missing fast-path proof.
- **Selective E2E prerequisites are revision-bound:** dispatch a targeted E2E run only after the same PR head has successfully published its required managed images. If dispatch preflight fails because that exact-head publication is absent or still running, classify it as a prerequisite-ordering failure rather than a test regression; wait for the publication outcome, then dispatch once. Do not blindly retry the failed run.
- **Docs / generated skills:** run the docs generator used by the repo, commonly `python3 scripts/docs-to-skills.py docs/ .agents/skills/ --prefix nemoclaw-user`, then `npm run docs` or `make docs` when docs build behavior changed. If hooks expect generated `dist`, run `npm run build:cli` too.
- **GitHub Actions / automation:** add or update static workflow tests; verify triggers, permissions, no unsafe interpolation, no unnecessary checkout, shell syntax, and required token permissions such as `id-token: write` for provenance.
- **Policy / blueprint / shields:** update validation tests and assert important fields explicitly, not just object presence. For shields or security posture, assert exact owner, mode, lock/chattr state, legacy layout handling, and run the relevant selective E2E when possible.

## 5. Commit (sign-off required)  - the agent runs commit directly

- **Sign-off:** NemoClaw requires [DCO](https://github.com/NVIDIA/NemoClaw/blob/main/CONTRIBUTING.md) sign-off. Every commit must use `-s` or `--signoff`.
- **Author and Signed-off-by:** GitHub username is **deepujain**. Use real name and email so both **Author** and **Signed-off-by** show **Deepak Jain &lt;deepujain@gmail.com&gt;** (not "dejain" or the GitHub username). Always use `-c user.name="Deepak Jain" -c user.email="deepujain@gmail.com"` and `--author="Deepak Jain <deepujain@gmail.com>"`.
- **Treat repository Git identity as test-contaminated state.** Tests and fixtures can write `Test User <test@example.com>` into the shared worktree config. After the final test run and immediately before every commit or amend, inspect `git config --show-origin --get user.name` and `user.email`, restore them if needed, and still pass the explicit `-c user.*` plus `--author` arguments below. Never rely on a previously correct config.
- **Message:** Clear summary; reference the issue (e.g. `Fixes #NNNNN`). Use **single quotes** in shell to avoid zsh history expansion.
- **Preserve the upstream hook contract.** Run required hooks and validation. If a hook is unavailable, follow the documented substitute and report its limitation; do not skip it merely to simplify publication.
- **Commit only the fix files.** Do not add or commit any `PR_NNNNN_body.md` (that file is for copy-paste only).
- **Verify after commit:** Run `git log -1 --format='%B'` and remove any tool-attribution trailer before delivery.
- **Stop on GitHub `no_user`.** Immediately after each push, query every PR commit through GitHub's commit API. Local `%G? = G` is insufficient: if GitHub reports `verification.verified: false` or `reason: no_user`, do not post a completion/review comment or wait for CI. Keep the readiness gate blocked and use current upstream recovery. Do not rewrite already published commits; repair unpublished identity/signing state before the next permitted publication.

**Commit command (agent runs this directly):**

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
git add <list of changed files>
git -c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" commit -s -S --author="Deepak Jain <deepujain@gmail.com>" -m 'fix(scope): short summary

Fixes #NNNNN'
```

**Amend command for an unpublished commit only:**

For a published PR, add a follow-up commit or use an explicit upstream recovery
decision; do not amend away the reviewed remote head.

```bash
cd /Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw
git -c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" commit --amend -S -s --author="Deepak Jain <deepujain@gmail.com>" -m 'fix(scope): short summary

Fixes #NNNNN'
```

## 6. Push and open PR  - the agent runs push directly

Use the current upstream contributor-create-pr publication reference rather
than an unguarded push recipe. Supply repository, branch, local publication SHA,
expected remote state and PR identity. Prove the reviewed remote SHA remains an
ancestor, perform the exact conditional ref update, and verify remote/PR readback
and GitHub commit verification. A lease alone does not authorize history rewriting.
Stop on changed or unknown state under the upstream recovery contract.

Prepare the trusted PR template, including PR-body DCO, before the separate PR
creation write. Before writing any branch, apply the current upstream
source-repository eligibility gate. If required CI or manual PR E2E is
same-repository-only, use an authorized `NVIDIA/NemoClaw` branch or stop before
publication for an identified repository-branch owner; never open a predictably
ineligible fork PR as a draft. Use a fork only when every required path supports
fork heads and the task authorizes that fork. Code-changing and sensitive PRs
start draft; non-sensitive docs may use the upstream exception. For an eligible
code PR the creation command includes `--draft` and the selected source branch:

```bash
gh pr create --repo NVIDIA/NemoClaw --base main --head <eligible-owner>:<branch> --draft --title 'fix: short summary (Fixes #NNNNN)' --body-file PR_NNNNN_body.md
```

Use the actual approved base/branch/title/body. Reconcile the created PR's
identity, head, metadata and draft mode under the upstream one-creation/recovery
budget. Publication is not an atomic push-plus-PR transaction.

Follow [the two readiness gates](references/issue-to-human-review.md) after
creation and every update. CodeRabbit normally skips automatic draft review;
Advisor follows eligible successful PR CI. Recollect post-promotion automation
before claiming readiness for a human. Use an existing authorized continuation
when available; otherwise report the exact pending gate without inventing a
successful result or silently scheduling a new recurring task.

## 7. PR description and handoff

- Create a local file (e.g. `PR_NNNNN_body.md`) for the PR description; do not commit it. Use it for copy-paste into the GitHub PR description.
- **PR title:** Include the issue number so the PR links to the issue and is easy to find. Use: `fix: short summary (Fixes #66)` or `fix: short summary (#66)`. Example: `fix: use nvcr.io/nim/nvidia/nemotron-3-nano for NIM local pull (Fixes #66)`.
- **PR body format:** Use the current NemoClaw PR template, not a short custom body. Include Summary, Related Issue when applicable, Changes, Type of Change, Quality Gates, Documentation Writer Review, DGX Station Hardware Evidence, Verification, and `Signed-off-by: Deepak Jain <deepujain@gmail.com>`. Include "Fixes #66" (or Closes #66) in the body only when the PR fully resolves the issue so GitHub auto-closes it on merge; otherwise use `Refs #66`.
- **Documentation Writer Review is revision-bound evidence.** After every commit, merge-from-main update, conflict resolution, or maintainer push, rerun or refresh the documentation review and update its head/blob receipt metadata to the latest PR commit. Do this even when the final change is test-only: the receipt attests to the complete final change set, not only the latest file. In the PR body and review comments, say `latest PR commit <sha>` or cite the SHA directly; do not use `current-head` or `exact-head` as revision terminology.
- **Assign lifecycle ownership to exact actors.** When documenting a multi-process or multi-component boundary, name which actor creates, opens, maps, validates, reads, closes, removes, revokes, terminates, and reaps each resource. Do not collapse parent and child responsibilities into a collective launcher/service claim, and do not describe a control as `secure` or `reliable` without naming the implemented mechanism and its recovery path.
- **Re-read CodeRabbit's live release block.** CodeRabbit can regenerate and overwrite its auto-generated PR-body release notes after a later push or review cycle. After CodeRabbit completes, fetch the live PR body again and verify that the marked release-note block still states concrete controls and failure outcomes accurately; do not trust an earlier local body copy or assume a prior manual correction survived.
- **Issue linkage discipline:** Use `Fixes #NNNN` only when the PR fully resolves the issue. Use `Refs #NNNN` when the PR handles one symptom, a defensive hardening, or a follow-up while the issue should remain open; explain the remaining scope in the PR body.
- **Evidence it works is mandatory.** Every PR must show concrete validation, not just "looks correct". For normal code changes, include the exact local test/build commands and outcomes. For environment-sensitive fixes, include the real workflow or smoke/e2e evidence that matches the bug report.
- **Launch every Quality Gate honestly.** Mark whether tests were added, existing tests cover the change, or tests are not applicable with a concrete justification. For sensitive paths, either cite the reviewer/approval link or explicitly say review is pending. For skipped, non-success, or missing CI, name the check and justification or leave it pending rather than implying it passed.
- **DGX Station evidence is a real section.** For Station/platform changes, include tested commit, profile/scenario, result, and supporting evidence links. For non-Station changes, explicitly mark the fields not applicable instead of deleting the section.
- **Use `npm run check:diff` when hooks are skipped or unavailable.** Recent merged PRs cite this as the broad gate substitute for normal `pre-commit`, `commit-msg`, and `pre-push` hooks. Pair it with targeted tests for the changed behavior.
- **Before/after evidence is preferred.** For runtime bugs, health probes, installer failures, and workflow behavior changes, include a short pre-fix failure and post-fix success signal when feasible. If live repro is unavailable, say what environment was missing and which focused tests exercise the failing contract.
- **Writing pass:** Before handing off `PR_NNNNN_body.md` or any PR comment/review reply, run the final prose through the Pulsar `humanizer` skill at `library/skills/humanizer/SKILL.md`. Keep issue numbers, commands, evidence, and exact claims unchanged.
- **Do not open PRs based on AI alone.** If you only have code inspection and no meaningful validation, stop and gather evidence before opening the PR.
- After implementing and testing, the agent runs commit and push directly, then creates the PR with `gh` when auth is available. If PR creation fails because of auth or repo permissions, say that explicitly and provide the deep link plus the local PR body path.

## 8. Fixing an open PR (conflicts, review feedback, or updates)

When the user shares a PR URL, it means there is something to act on: reviewer comments, CI/CD failures, merge conflicts, or a requested rebase. **Always read the PR page first.** Inspect CodeRabbit applicability and findings, human feedback and CI. Check actual mergeability; a behind count is not a conflict. Resolve conflicts through the upstream-permitted base integration and publication procedure.

If the user shares a PR URL, **use that PR**. Do not open a second PR for the same issue. Check out the PR branch, make the fix there, commit, and push back to that existing PR unless the user explicitly asks for a replacement branch.

If the user shares a NemoClaw author PR-list URL or says "open NemoClaw PRs/MRs", treat that as a request to sweep every currently open PR for that author in `NVIDIA/NemoClaw`: list PRs, inspect CodeRabbit, bot, human review comments, CI checks, out-of-date/conflict state, and stale/cancelled statuses for each PR; fix actionable issues on existing branches; push follow-up commits directly; then re-check and report the NemoClaw readiness matrix with one column per PR to the user. Do not post routine sweep progress or per-PR status comments on GitHub. The matrix is the private handoff after action, not a substitute for action. If a pushed fix leaves checks pending, especially CodeRabbit `PENDING` after a new head commit, do not call the PR clear. Poll when practical, schedule a delayed CI/review follow-up when the user requested it and tooling supports it, or mark the PR as `rerunning: CodeRabbit pending` in the user handoff with the exact check still open.

Treat an authored draft as active maintenance. Use the separate draft-exit and
human-review-readiness gates in [the lifecycle reference](references/issue-to-human-review.md).
Wait for scheduled evaluation, repair candidate-owned defects, and promote only
when Gate A passes. Then collect newly triggered automation before Gate B. A
post-promotion pending review is not by itself a reason to toggle back to draft;
keep/return to draft for candidate-owned repairs as upstream policy requires.
Name a blocked gate and its owner without inventing a rerun or reviewer request.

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

### PR repair and replenishment

Plain `sweep` and `pulsar sweep` are compatibility aliases for repair-only
`pulsar repair`; they maintain existing PRs and do not select a new issue.
`pulsar launch`, `sweep and replenish`, and their documented aliases first
repair every existing PR and then restore eligible queue slots. A scheduled
task whose saved objective explicitly includes replenishment keeps that
behavior even if its display name still contains `sweep`.

- **An explicit user pause overrides replenishment.** When the user says no new
  PRs, pause issue selection, branch creation, pushes for unpublished work, and
  PR creation until the user explicitly resumes them. Continue reconciling
  departed PRs and maintaining every existing open PR through conflicts, CI,
  reviews, and base updates. Do not interpret a later `sweep` or scheduled
  heartbeat by itself as permission to resume new-PR creation.
- During Replenish, after open-PR maintenance and departed-PR reconciliation,
  always run the replenishment gateway unless an explicit user pause is
  active. This applies to manual and scheduled replenishment even when no PR
  merged since the previous run.
- An empty authored-PR queue is not a no-op condition. It is a healthy queue
  that must proceed to candidate discovery and attempt enough independent new
  contributions to restore the queue target.
  Do not return only `No open PRs` without running issue discovery, overlap and
  linked-development checks, and the recent-merged-PR calibration required by
  this skill.
- NemoClaw enforces a maximum of **10 open PRs per non-exempt contributor** via
  `.github/workflows/pr-limit.yaml`; the newly opened PR counts toward that
  total, so do not attempt an eleventh PR. Read the current workflow before
  relying on an exemption because the core-maintainer list can change.
- Maintain **10 open, healthy, non-overlapping PRs at all times** for this
  contributor while the repository's current contributor-limit policy permits
  it. Treat ten as the queue target and hard ceiling, not an optional working
  target. Every manual or scheduled replenishment must read `.github/pr-limits.json`
  from current canonical `main`; if the live `deepujain` entry changes, use the
  lower of that value and the configured target. When the queue is below the
  resulting target, discover and complete enough independent issue recipes to
  restore it in the same sweep when qualified collision-free candidates exist.
  There is no default time-based publication throttle. Run each recipe
  independently; do not wait for the user to request replenishment.
- Treat queue health as a stricter gate below the numeric limit: do **not** open
  a new PR while authored branches are stale, conflicting, red, blocked on
  runner approval you have not surfaced, or waiting on follow-up you can still
  handle in the same sweep. An authored draft with contributor-actionable work
  is unhealthy until that work is complete; finish its readiness path before
  publishing another PR.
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
- If the queue is healthy, pick well-scoped issues using the normal NemoClaw
  issue-selection rules and run each full new-PR recipe independently end to
  end: branch, implementation, focused and broad validation, signed commit,
  push, PR creation, and initial CI/review check. Never lower evidence or scope
  standards merely to reach the target count.
- A below-target sweep may finish without restoring the live target only when
  discovery found no qualified collision-free, evidence-backed candidate or a
  concrete repository-policy, queue-health, or environment blocker prevents
  safe execution. Record the candidates checked and the exact blocker; a
  surfaced runner-approval gate or `no open PRs` is never sufficient by itself.
- Report the outcome explicitly in the sweep output: `opened new PR`,
  `issue selected, PR in progress`, or `replenishment skipped` with the exact
  blocker such as queue still unhealthy, overlap risk, no good candidate, or
  maintainer policy friction.
- **Refresh live state at the delivery boundary.** After the last push, PR
  create/edit/comment, or other remote mutation, query the authored-open PR
  set again and compare every live head with the then-current `main`. Also
  re-read exact-head signature, CI, review, and publication state. An earlier
  graph observation, planned PR, or just-created PR URL does not prove the
  final count or freshness. If the count changed, reconcile the queue. If the
  base advanced, reassess relevant evidence without automatically integrating
  it or restarting checks. Complete the sweep
  only when the final receipt names the refresh time, current base SHA, exact
  open set, and per-branch `behind_by` result.

Every NemoClaw sweep, including plain `sweep`, uses the shared
[sweep output contract](../../references/sweep-output-contract.md). Use this
ordered NemoClaw-specific readiness checklist; one matrix column represents
each authored open PR:

1. `CodeRabbit` - status plus every current actionable or paused-review finding.
2. `PR Review Advisor` - workflow-run URL, evaluated commit, blocker-gate
   result, and finding disposition.
3. `Main CI` - build, typecheck, CLI shards, unit and integration aggregates.
4. `Managed Images` - image builds, startup checks, publication identity, and
   exact all-agent managed-runtime activation.
5. `Self-hosted E2E` - selected suites, generic NVIDIA GPU lane, and exact-head
   qualification state.
6. `Security and Static Analysis` - CodeQL, ShellCheck, hashes, audits, and
   repository static checks.
7. `Governance` - DCO, verified signatures, commit/title policy, maintainer
   edits, and growth guardrails.
8. `Documentation Contract` - docs build/preview, CLI-installer parity,
   generated skills, and revision-bound documentation review when applicable.
9. The shared tail: `Branch currency`, `Human review`, `RFR status`, `RFM
   status`, `Overall status`, and `Next Action Item`.

Use [the lifecycle reference](references/issue-to-human-review.md) for the gate
criteria and recovery rules:

- **RFR:** report draft, non-draft/automation pending, or ready for human review.
  GitHub promotion is not sufficient evidence of human-review readiness.
- **RFM:** qualifying human approval plus fresh applicable merge gates and no
  unresolved requested change. This is not permission to merge.
- **E2E:** state applicability and evidence separately; neither an Advisor
  recommendation nor a dispatch is a passing run. Required E2E blocks the
  applicable gate; non-required lanes keep their actual state.
- **Branch lines:** take CodeRabbit, Advisor and required checks from the PR's
  base branch. A PR on `v1` or another line without CodeRabbit or the Advisor
  reports those rows as not applicable, not pending. See
  [peer review](references/peer-review.md#read-the-prs-base-first).
- **External coordination:** do not request reviewers, mutate Project fields or
  post Slack announcements from a readiness label alone. Preserve explicit user
  authority and current repository policy. Post-merge/release/QA are separate.

During PR Repair, execute every contributor-owned `Next Action Item` until the
requested handoff target is reached. Parallelize independent
PRs in isolated worktrees when agent capacity permits, then refresh the matrix
from live exact-head evidence before learning or replenishing.

For a completed failure or missing evidence, classify the cause and next owner
using the lifecycle reference. Repair valid candidate defects. Retry unchanged
work only under current checked-in transient retry policy; keep pending runs
intact. Failed/missing Advisor specialist evidence requires a maintainer decision
before rerun or deferral. Never add an empty commit to bypass that boundary.
An external decision on one PR does not prevent independent contributor work.

### 8.1 Investigate

1. **Read the PR first.** Prefer `gh` when authenticated:
   - `gh pr view <url-or-number> --repo NVIDIA/NemoClaw --comments`
   - `gh pr checks <url-or-number> --repo NVIDIA/NemoClaw`
   If `gh` is unavailable or unauthenticated, fall back to web fetch on the PR page.
   Look for **all** of these:
   - **CodeRabbit review comments and nitpicks** - NemoClaw PRs get automated CodeRabbit reviews. Address every nitpick (even optional ones) unless the user says to skip.
   - **PR Review Advisor discovery is mandatory and separate from normal checks** - NemoClaw publishes Advisor results from a `workflow_run`, so `gh pr checks` and `statusCheckRollup` can be fully green while the Advisor blocker gate failed. For every open PR, find the latest `<!-- nemoclaw-pr-review-advisor -->` comment, extract its Actions run and evaluated commit, compare that commit with the live `headRefOid`, and inspect the run's `Require no Advisor blockers` job. If the comment is missing, malformed, stale, pending, or failed, report that exact state and never classify the PR as healthy or Advisor-green. For a failed gate, read the specialist finding artifacts rather than relying only on the job name.
   - **PR Review Advisor findings must be closed out** - Inspect every scheduled specialist and classify findings on the evaluated head/base. Repair valid in-scope findings; evidence-backed false positives, inherited failures and advisory items may need no code change. Required failed checks remain failed until their actual gate is satisfied. Evaluate E2E recommendations for applicability rather than treating every recommendation as a defect.
   - **Track Advisor and E2E separately** - Verify Advisor head/base and `Require no Advisor blockers`, then independently verify each applicable E2E run and tested identity. Self-hosted qualification is conditional, not a universal green-dashboard prerequisite. Report pending, failed, stale, missing and N/A precisely; dispatch and recommendation receipts are not test results.
   - **Separate Advisor execution from its blocker decision** - The Advisor workflow can execute its specialist jobs successfully and still fail `Require no Advisor blockers`. Read that gate's log and the relevant specialist evidence. Report code/test failures separately from Advisor findings and unresolved E2E recommendations; do not summarize the whole run as “Advisor did not run” or “all tests failed.”
   - **Resolve E2E recommendations with exact evidence** - When an Advisor names a scenario, inspect the supported E2E catalogue and workflow inputs to determine whether the normal PR selection includes it. Do not assume the default shard is the entire catalogue or that an unselected test failed. If a matching supported scenario exists and its prerequisites are met, run it against the exact PR head and record the workflow/run/job link and tested SHA. Then refresh Advisor and verify its exact-head blocker gate; a passing targeted run or a PR comment alone does not prove the Advisor accepted the recommendation. If no matching supported scenario exists, identify whether new coverage or a maintainer disposition is needed rather than fabricating a test result.
   - **Advisor infrastructure/model failures** - Do not repair application code for a failed reviewer protocol. Record the exact head, specialist, run/job and artifact evidence, and obtain the maintainer rerun/defer decision required by the shared upstream follow-up contract. A zero-blocker summary does not turn failed collection green. No automatic rerun or empty retrigger commit.
   - **CodeRabbit pre-merge warning tables** - treat the main review body and inline review comments as actionable. Generic pre-merge warning rows, such as docstring coverage warnings on TypeScript or test-only PRs, are status signals unless CodeRabbit also posts a concrete inline/requested change. Do not add low-value docstrings just to satisfy a generic warning if it conflicts with repo style.
   - **Paused CodeRabbit reviews** - after several follow-up commits, CodeRabbit may pause automatic review while its existing status remains green. Read the latest top-level CodeRabbit comment for a pause notice. When the branch is stable, post a short `@coderabbitai review` (or resume command when appropriate), wait for the fresh review, and inspect its findings before declaring the PR clear.
   - **Resolved-thread latest-comment check** - do not trust `is_resolved` by itself. A bot or reviewer can add a newer actionable reply after the thread was resolved, including a finding that the first fix was incomplete. For every thread, inspect the latest comment timestamp/body; if the latest reply requests another change, reopen the work, fix it, and leave the thread resolved only after the new head is acknowledged.
   - **Conflict banner** - A conflict is distinct from being behind. Resolve through permitted base integration, at most once per evaluation cycle, preserving published remote ancestry.
   - **CI/CD failures** - check the checks section for failing tests or lint errors. Inspect failing logs and treat each failure as actionable, but classify scope before editing: fix in-scope regressions, narrow out-of-scope expansion, or mark external/runner approval gates as blocked/informational. A clean `gh pr checks` table can still hide required workflows that never created check runs. When branch protection or a reviewer reports missing lanes, inspect the latest commit's check suites and Actions runs for `conclusion: action_required`; list the exact workflow names and links, resolve every review thread you can, and state that a PR vetter must approve the workflows instead of claiming CI passed or creating another commit.
   - **Human reviewer comments and handoff** - any requested changes from maintainers. Keep RFR, reviewer assignment/request, approval, and merge readiness distinct. Once applicable automated gates establish RFR, make the human handoff explicit: if the user has asked for a named reviewer and policy permits, request that reviewer and report that the PR is waiting on them; otherwise state the reviewer-request action and owner. Do not leave “human review pending” indistinguishable from agent repair or claim that RFR itself requested a reviewer.
   - **Review bodies even when checks are green** - `gh pr checks` can report CodeRabbit/pass while fresh human `COMMENTED` reviews or older CodeRabbit review bodies still contain actionable concerns. Always inspect `gh pr view <pr> --json reviews,comments` after checking CI, especially after a push/rebase, before saying the PR is clear.
   - **Informational bot comments** - comments like "Possibly related open issues" are usually just issue-linkage FYI. Do not treat them as duplicate-PR warnings unless the comment explicitly points to another open PR or asks for a change.
   - **Closed duplicate / already-fixed issue state** - if the issue linked by the PR is already closed as duplicate, or reviewer/QA evidence shows the exact bug was fixed elsewhere, do not keep rebasing the branch by default. Verify the linked fix and behavior, then recommend closing the PR as superseded/covered unless maintainers explicitly want the branch as defense-in-depth.
   - **Scope-check reviewer concerns** - when a reviewer raises a broader product/design concern, compare it against the issue's stated bug, repro, and expected behavior before changing code. If the PR already fixes the issue as written, prefer a short clarification comment over silently expanding the scope.
   - **Workflow/config correctness** - for GitHub Actions or release automation changes, verify permissions, trigger patterns, and conditional branches are internally consistent. Example: `npm publish --provenance` on Actions needs `permissions: { contents: read, id-token: write }`, and prerelease tag logic must not be excluded by the workflow trigger.
   - **External CLI contract checks** - if the PR shells out to `openshell`, `docker`, `npm`, or another external CLI, do not stop at argv tests with a permissive mock. Verify the real subcommand shape against the tool help or parser definitions, and compare it with any known-good in-repo call sites before declaring the PR correct.
   - **Onboard entrypoint budget and helper placement** - if CodeRabbit or CI flags `src/lib/onboard.ts` growth, move logic into a focused helper under `src/lib/onboard/**` and bind it through existing helper/factory patterns. Do not fight the monolith budget with comments or unrelated cleanup.
   - **Fan-out budgets do not justify policy forwarding layers** - keep provider and security policy imports pointed at their canonical owner. Do not hide a direct dependency behind a one-use wrapper or re-export in an unrelated model or HTTP helper merely to lower measured fan-out. If probe token or timeout budgets change, update command documentation and add source-value parity coverage in the same PR.
   - **Codebase growth guardrails** - if a rebased PR unexpectedly expands a large test or entrypoint file, compare `git diff --stat upstream/main...HEAD` before pushing. Historical conflict resolution can accidentally carry an old whole-file version. Trim the diff back to the focused change and rerun build/focused tests before repushing.
   - **Documentation migrations during long-lived PRs** - when current `main` splits, renames, or replaces a documentation page touched by the PR, move the PR's guidance into the new canonical page instead of restoring or continuing to edit the obsolete path. Recheck navigation/index references, run the current docs validation, and refresh the Documentation Writer Review receipt on the resulting exact head.
   - **Test-size budget guardrail** - if CI says a legacy test file exceeded its line budget, do not raise the legacy budget unless the repo maintainers explicitly want that. Move new coverage into a focused `test/*` file under the default budget, keep the legacy file at or below its existing budget, and rerun the focused tests plus build/typecheck.
   - **E2E Advisor / selective E2E guidance** - Classify the recommended suite as required or advisory using current policy and maintainer direction. Run or obtain the applicable evidence when authorized. Unavailable required E2E remains blocked; a focused test or explanation does not substitute for it.
   - **Approval / fork-runner state** - note when checks are waiting on maintainer approval for fork workflows. NVIDIA may post a `copy-pr-bot` comment saying "This pull request requires additional validation before any workflows can run on NVIDIA's runners" with contributor/vetter links. That is a runner-approval gate, not a code defect. Do not try to fix it in code; mention it in the handoff and continue addressing CodeRabbit, human comments, conflicts, and actual CI failures.
   - **Same-repository SDK package gate** - when a fork PR's source diff requires the reviewed OpenShell SDK artifact but `.github/workflows/openshell-sdk-package-pr.yaml` restricts artifact generation to branches in the upstream repository, classify the skipped package job and dependent CLI shards as a fork-boundary gate, not a product regression. Do not churn the branch or repeatedly retrigger the workflow. Record the exact dependency chain and accept a maintainer-owned replay only after confirming the stable patch ID and original authorship are preserved. If that replay is equivalent or stronger, close the fork PR as superseded without deleting its recoverable branch, and track any remaining live-environment proof on the replay.
   - **Approval after a changed candidate** - Re-read qualifying approval, relevant base evidence and effective rules after every push. Do not infer approval of a new candidate solely from `reviewDecision=APPROVED`. Record the exact reviewer action needed without automatically requesting review or adding code churn.
   - **Other overlapping open PRs** - if the PR touches shared hot files (`bin/nemoclaw.js`, onboarding helpers, workflow files, common tests), inspect other open PRs touching the same files so you do not miss collision context or hidden rebase pressure.
2. **Check out the PR branch locally** - the agent may run `git checkout <branch>` (sync step).
3. **Fetch upstream** - `git fetch upstream` (sync step).
4. **Plan the work** - Collect scheduled feedback, classify findings, batch valid in-scope repairs, and integrate the actual base only when the upstream follow-up contract permits it.

### 8.2 Resolve

1. **Edit the conflicted or outdated files**  - the agent resolves conflict markers and updates code as needed (implementation step, same as §4).
2. **Update tests**  - if the resolution changes behavior, update test expectations (same as §4).
3. **Run tests**  - `npm test` from repo root. Fix any failures introduced by the resolution.
   - Do not run full `npm test` matrices for multiple NemoClaw worktrees in
     parallel on one host. The Vitest integration projects are timing-sensitive;
     host contention can turn unrelated 5-second tests into a broad false-failure
     storm. Run focused touched-path tests in parallel if useful, but run the full
     matrix serially with a generous timeout. If even a serial full matrix times
     out across many untouched files while `npm run validate:pr` and all focused
     tests pass, classify it as a local capacity signal, not a branch regression,
     and rely on the isolated GitHub jobs for the full matrix.
   - **Let a normal push own final publication validation.** Since merged
     PR #11591, the pre-push gate builds the required CLI/plugin artifacts and
     runs the read-only publication checks once with the required heap. Run
     focused tests on the working tree, commit the final patch, then use a
     normal `git push`; do not run a redundant explicit `validate:pr`
     immediately before that push. Use explicit `npm run validate:pr` only for
     deliberate local qualification without publication or to diagnose the
     gate, and record the exact command that actually ran.
   - Do not run `prek` or `validate:pr` concurrently in linked worktrees while
     either worktree has unstaged changes. Their repository-level stash/hook
     state can interfere across worktrees. Commit first and validate the
     worktrees sequentially when pre-commit hooks may stash or rewrite files.
4. **Stage and commit** - Add a signed, DCO-compliant follow-up commit for an already published PR. Do not amend away its reviewed remote head. Validate the committed candidate and use the upstream guarded publication procedure.

### 8.3 Integrate the base only when permitted

Follow current `.agents/skills/_shared/pr-follow-up.md`: integrate for a conflict,
a required merged dependency, or the final gate; at most once per evaluation
cycle. Fetching comparison evidence is allowed without changing the candidate.
Do not integrate just because `main` advanced while reviews were running.

Use the actual target branch, including a release or stacked base. For a published
PR, preserve the reviewed remote SHA as an ancestor. Prefer an allowed merge when
a rebase would rewrite published history. GitHub's rebase endpoint also loses
contributor signatures and is not an acceptable shortcut. Verify identity,
signatures, conflict resolution and focused validation after any integration.
If no method satisfies the current publication contract, report the precise
maintainer decision required rather than weakening the contract.

### 8.4 Guarded publication and completion communication

Use the upstream contributor-create-pr publication procedure described in §6.
Capture immutable expected state, preserve concurrent remote commits, enforce
ancestry and an exact conditional ref update, then read back the PR and branch.
Stop this invocation on changed, unchanged-after-failure, or unknown state as
that procedure requires. Do not refresh a lease and retry blindly.

The legacy `sweep-maintain-pr.sh` cannot implement this contract and returns
`POLICY_HANDOFF` for NemoClaw. Continue with the upstream contributor stage owner;
that exit is neither a completed repair nor an external blocker.

Do not post a PR comment merely because a push, rebase, fix, or validation run
completed. Continue the repair loop and wait for the goal-gated communication
boundary above. When the defined goal is reached and a material reviewer-facing
receipt is useful, update the existing author receipt when one exists; otherwise
post one short comment with `gh`. The comment states the user problem and impact,
the owning fix, and meaningful latest-commit evidence. Add one sentence for a
proven external exception without implying that the failed suite passed. Do not
append a generic readiness declaration.

If `gh` auth is broken or unavailable, provide the comment as plain text in chat for the user to copy-paste onto the PR. Keep it brief, casual, and human. A touch of humor is welcome. Never use the em dash character.

**Use shell-safe comment bodies.** Prefer plain single-quoted text without backticks, `$()`, or other shell interpolation inside `gh pr comment --body ...`, or write the body to a file first. Do not let command substitution garble the comment or accidentally execute local commands.

Use an allowed completion comment to tell reviewers only the material final result, what changed since their last look when relevant, and the validation that makes the latest commit actionable. Do not dump local-only environment problems, agent-shell auth quirks, worktree setup oddities, unrelated test failures, or intermediate repair history into a PR comment unless a durable blocker requires reviewer action.

**Re-read the PR after each push before declaring it done.** CodeRabbit often posts a fresh actionable review on the new head commit within minutes. For open-PR work, do one more read of the latest PR comments/checks after your push or rebase. If a new actionable comment appears, address it in the same thread instead of stopping early.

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

**Do not treat GitHub's `mergeStateStatus: BLOCKED` as proof the branch is still stale.** After a rebase/push, verify locally with `git merge-base --is-ancestor upstream/main HEAD`. If that succeeds, the branch already contains current `main`, and `BLOCKED` usually means required checks or review state rather than "out of date".

**When handling multiple NemoClaw PRs in parallel worktrees, do not rely on `git stash` as a per-worktree scratchpad.** Stashes are repo-global and can be restored in the wrong worktree. Prefer leaving helper files like `PR_NNNNN_body.md` untracked, or move them aside within the same worktree instead of using shared stash entries.

**Style rules for PR comments:**
- 2-4 sentences max. No walls of text.
- Sound like a human, not a changelog.
- Before posting a PR comment or review reply, run the final text through the Pulsar `humanizer` skill and preserve the same issue number, commands, and test evidence.
- Never use the em dash character.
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

---

## Lessons learned (from real contributions)

- **Start new issue work with a merged-PR scan.** Before picking an issue, read the latest 10 merged non-deepujain NemoClaw PRs. Current merged work is the best signal for file layout, validation commands, review standards, and recently introduced helpers.
- **Prove candidate independence before claiming it.** Run the candidate's
  expected focused and broad validation against current `main`, and trace every
  pre-existing failure to its owning issue or PR. Skip the candidate when its
  clean gate depends on unmerged work owned elsewhere; dependency stacking is
  allowed only when the user or maintainer explicitly requests that workflow.
- **Recent merged practices to mirror when relevant:** `npm run typecheck:cli`, `npm run source-shape:check`, `npm run format:check -- <files>`, `bash -n` for shell scripts, static workflow tests, selective E2E runs/comments, docs-to-skills regeneration, and `make docs`.
- **Use the full NemoClaw PR template.** Recent project-member merges consistently include Summary, Related Issue when applicable, Changes, Type of Change, Quality Gates, DGX Station Hardware Evidence, Verification, and Signed-off-by. Short custom PR bodies are now lower-probability unless the repo template changes again.
- **Quality Gates are reviewed content.** Launch tests/docs/sensitive-path/CI-waiver checkboxes with concrete justifications. Do not leave sensitive-path review, skipped CI, or docs warning state ambiguous. During every sweep, refresh these checkboxes from current-head evidence: when a reviewer explicitly records that the sensitive-path review found no blocker, check that gate and link the exact review even if its GitHub state is `COMMENTED`; do not leave the body saying only that review was requested. Use revision-bound wording such as `Security review of latest PR commit <sha> passed`; after an empty CI-retrigger commit, name the new SHA and state that its tree is unchanged from the reviewed content commit rather than using vague `current-head review` wording.
- **`npm run check:diff` is the normal broad-gate fallback.** When hooks are skipped or unavailable, run and cite it. Pair it with targeted tests for the changed behavior.
- **PR Review Advisor is part of review handling.** Recent merged PRs addressed or explained PRA findings just like human review findings. Valid PRA items got a focused fix plus commit/test evidence; false positives got concise explanations backed by exact pinned commits, blobs, or tests.
- **Security-sensitive historical fixtures need exact identity binding.** For old installer, image, archive, or dependency remediation work, bind behavior to exact reviewed identities such as ref + full commit SHA + package version, SRI/tarball URL, and metadata hash. Add negative tests for mixed identities and for failure paths that must not partially rewrite artifacts.
- **Trusted artifact paths need one real handoff contract.** When a reviewed producer, cache key, sparse workflow checkout, and Docker consumer share repository inputs, resolve them through one symlink-safe helper, include that helper in every trusted sparse checkout, and execute the real producer output through the production verifier before publication. Text assertions over workflow or Dockerfile source do not prove the boundary ([#11075](https://github.com/NVIDIA/NemoClaw/pull/11075)).
- **Docs can still need contract tests, but only for executable or user-critical guidance.** Recent docs merges added focused docs-contract tests for installer variables, platform status, starter prompt assets, and policy preview semantics while still avoiding unrelated runtime test churn.
- **Station/platform docs need explicit evidence boundaries.** If a platform is tested with limitations, keep `ci_tested` / caveat status, installer disclosure, prompt assets, and docs in sync, and cite exact hardware evidence or mark it not applicable.
- **Documentation must separate present behavior from planned ownership.** An open issue, named future integration, or generic action is not evidence that a specific caller or lifecycle exists. Describe current caller obligations without assigning them to unimplemented components, and require a checked-in call site or explicit external evidence before using present-tense implementation claims.
- **Parser fixes should use escaped-defect fixtures.** Include the exact failed runner/output shape, validate semantic fields, and add a rejection case for unrelated lookalike output.
- **Contract tests must consume the shipping owner.** When a manifest, registry, schema, or catalog owns the accepted values, derive positive and invalid test fixtures from that production export instead of copying literals into the test. A mirrored fixture can stay green while the shipped contract changes and creates a second maintenance owner.
- **Fail-closed changes need a positive boundary test.** Alongside malformed-input rejection, prove a representative valid input still applies and persists through the public state boundary. After an early return narrows a value, remove downstream null guards that became unreachable so the implementation communicates the new invariant rather than preserving the old bug's assumption.
- **Layered configuration cleanup must prove effective absence.** When a tool resolves project, XDG, and home configuration layers, inspect every writable layer before mutation, abort before changing anything if any copy has drifted, remove every matching managed copy, and finally query normal precedence to prove no stale entry resurfaces.
- **Test every persisted format the cleanup probes.** If production cleanup scans multiple supported formats such as `.json` and `.jsonc`, process-level tests must exercise owned removal and drift refusal for each format. Path-construction assertions alone do not prove that a format is parsed, preserved on drift, or removed without exposing a lower-precedence copy.
- **Strict snapshot failures must clean only their newly created backup.** When a strict pre-upgrade snapshot returns a timestamp path and then reports failure, remove only that path through the existing path-confined backup-removal boundary. A successful cleanup must remove its manifest from downstream evidence; a cleanup failure must preserve the original backup failure and add the exact cleanup diagnostic. Test successful cleanup, cleanup failure, and unchanged non-strict behavior ([#11589](https://github.com/NVIDIA/NemoClaw/pull/11589)).
- **Persisted lifecycle state must survive mutable definitions.** Status and cleanup should prefer the adapter and ownership facts recorded with the resource. If a current agent/plugin definition was removed or changed, use a safe persisted/default fallback rather than crashing or silently switching ownership semantics.
- **Fallbacks must not bypass authoritative loaded configuration.** Resolve the current agent/plugin manifest first and use a default path only when loading genuinely fails. Test non-default configuration through the public status or lifecycle boundary, not only the helper, so an early fallback cannot silently inspect the wrong workspace.
- **Best-effort diagnostics include their failure reporters.** If a logger catches write or injected-logger failures, any `onError` callback it invokes must also be guarded so diagnostics cannot replace the runtime result. Regression tests should use throwing spies and assert each write, logger, and reporting callback executes, rather than relying only on `not.toThrow()`.
- **Assert best-effort callback effects after the public call.** When production catches callback failures, an assertion thrown inside a test double can be swallowed and leave a false green. Record the observation in the callback, let the public lifecycle finish, then assert the recorded state outside the caught boundary. Merged #11506 used this pattern to prove channel shutdown held the portable-host fence.
- **Command-shape changes require lifecycle-wide regression runs.** Updating external-tool argv affects more than builder tests. Search for command-string mocks and run status, ownership, destroy recovery, and crash-consistency suites so stale test doubles and real rollback gaps are found before CI shards find them.
- **Isolate standalone TypeScript subprocesses from Vitest's source loader.** A Node child launched with its own `--experimental-strip-types` arguments can inherit Vitest's `NODE_OPTIONS` preload, rewrite a local `.ts` import to `.js`, and fail outside the loader's supported source roots (for example under `.agents/skills/**`). Clear only the inherited `NODE_OPTIONS` for a truly standalone child that already receives every required Node flag, preserve the mocked `PATH`, and include captured stderr as assertion context. When this unchanged failure comes from current `main`, fix it in a separate base PR and merge or rebase that fix before refreshing the contribution instead of adding unrelated test-harness code to the feature PR.
- **Never cite a gate that stashed the change under test.** `prek --from-ref ... --to-ref HEAD` can stash unstaged edits and validate only the committed head. Stage or commit the final diff first, confirm the gate output did not report stashing it, and always let the real pre-push typecheck run before claiming exact-head validation.
- **Refresh every changed workspace after a base update.** NemoClaw has root and nested package workspaces, including `nemoclaw/`. If a rebase adds dependencies or changes a workspace lockfile, install that workspace's declared dependencies before interpreting typecheck failures; a root install does not populate nested workspace modules.
- **Keep validation on the repository's npm lockfile.** NemoClaw owns
  `package-lock.json`; do not run validation through `pnpm exec` or reuse a
  `node_modules` tree containing pnpm metadata. A mixed tree can relocate
  Vitest types under `.pnpm`, create an untracked `pnpm-lock.yaml`, and produce
  false TS2883 declaration-portability failures. After a dependency-changing
  rebase, move the suspect tree aside, run `npm ci --ignore-scripts`, and invoke
  installed gates with `npx` before diagnosing source code.
- **Run native Oxfmt after every rebase and before exact-head validation.** Since
  merged #11403, formatting applies to every maintained JavaScript and
  TypeScript file, including edits to existing files; it no longer depends on
  Git history or the retired added-file wrapper. Let the pre-commit Oxfmt hook
  repair the branch, commit any formatter-only delta, then rerun focused and
  broad gates on the resulting head before pushing or posting a receipt.
- **Security scans apply to test fixtures too.** Avoid `existsSync(path)` followed later by a read or write of the same fixture path. Assert absence from one directory listing and assert presence with a direct read so CodeQL does not find a check-then-use filesystem race and the test still proves observable state. Likewise, do not open the same path twice merely to model duplicate-file identity; `O_NOFOLLOW` does not remove CodeQL's path-race finding. Open distinct private fixtures once, obtain one descriptor's `fstat` result, and mock the identity lookup for the second descriptor when the test needs both handles to represent the same underlying object.
- **Hardened readers must preserve documented system symlinks.** Before adding `O_NOFOLLOW` to a production transport, check whether the operating-system contract permits a standard symlink or fallback. Keep the general reader fail-closed, add a dedicated bounded reader that accepts only the documented resolved target, and cover the local transport, remote transport, unsafe-link rejection, fallback, and caller wiring in regression tests.
- **Merged PRs use subsystem-specific evidence.** Match the proof to the risk: argv-contract tests for shelling out, response-body tests for health probes, state-handoff tests for onboard/provider flows, exact mode/owner assertions for security, and docs generation checks for docs/skills.
- **Use `Refs` when the issue remains partially open.** Do not over-close broad issues with `Fixes` if the PR covers only one symptom. Reviewers have accepted PRs that clearly stated the remaining out-of-scope behavior.
- **Keep `src/lib/onboard.ts` thin.** New logic belongs in focused helpers under `src/lib/onboard/**` with factory-style dependency injection when existing code uses that pattern. Add tests around the helper rather than expanding the entrypoint.
- **Review replies should map fixes to evidence.** A strong response says what changed, which commit/test covers it, and any honest validation gap. Keep routine PR comments short; use detailed mapping only when multiple review findings need closure.
- **Do not edit migrated legacy paths.** Recent refactors moved inference support under `src/lib/inference/**`, onboard support under `src/lib/onboard/**`, and session state under `src/lib/state/**`. Check the current tree and recent merged PRs before touching old paths or resurrecting removed shims.
- **Prefer repo helpers over duplicated snippets.** Recent merged PRs extracted shared helpers for installer TTY guidance, E2E PATH refresh, gateway/dashboard state, model-router credential defaults, and policy/E2E validation. Search for a helper or constant before adding a new local copy.
- **Security token shapes need one authority.** Before adding a regex for a shell/E2E scan, search production secret and credential boundaries for existing provider prefixes and thresholds. Derive JavaScript and POSIX ERE forms from one provider/threshold table so tests do not create a third, drifting definition. If different boundaries intentionally use different confidence thresholds, name that distinction and add cross-boundary coverage.
- **Test the exact security scan command, not only its regex.** Shell credential-scan coverage should execute the generated command against fixtures and prove minimum thresholds for every prefix, POSIX-safe identifier boundaries, prefixed and suffixed lookalikes, NUL-containing files, both discovery/content scan paths, and redacted path-only diagnostics. When the same table feeds an in-process scanner, cover every provider prefix through that consumer too.
- **Workflow PRs need tests like code PRs.** For GitHub Actions changes, add static tests that verify events, permissions, shell syntax, no unsafe title/body interpolation, no unnecessary checkout, and token scopes.
- **Derive workflow deadlines from retry policy.** When a shared CI action changes its attempt timeout or retry schedule, export that schedule, discover every workflow caller, and test that each job deadline covers all attempts plus setup and evidence publication.
- **Restore read-only audit caches before cleanup.** When a trusted npm audit makes a populated cache read-only, restore owner-write permission in a `finally` block before removing the temporary root. The workflow fixture must include a nested cache entry and a failed-pack path so cleanup cannot hide the original result behind `EACCES` or `ENOTEMPTY` ([#11066](https://github.com/NVIDIA/NemoClaw/pull/11066)).
- **Docs updates may require generated skill updates.** If docs feed `.agents/skills/nemoclaw-user-*`, regenerate those skills and include that command in testing.
- **Policy changes need explicit semantic assertions.** Mirror policy entries across variants carefully and assert key fields like protocol, port, and provider identity instead of only checking that an entry exists.
- **Policy PRs should reuse the shipping-policy harness and cohort.** Use existing production constants, policy-path tables, and real-policy tests instead of creating a standalone hard-coded catalogue. Confirm whether each agent is shipping or candidate before changing its policy. If a parallel PR for the same issue demonstrably has the smaller shared-harness implementation, close the duplicate promptly rather than continuing both branches.
- **E2E changes need coverage registration.** When adding or changing nightly E2E scripts, update workflow job maps, CodeRabbit mappings when present, and `test/validate-e2e-coverage.test.ts`.
- **E2E config probes should expose state, not a predicate mini-language.** For lifecycle checks such as messaging add/remove, emit a small non-secret structured record with presence, enabled, plugin, and account facts, then assert the expected fields directly at each phase. Do not hide different lifecycle contracts behind mode strings or duplicate production's definition of “active”; include enabled-account state when the runtime uses it.
- **PR title with issue number.** Use e.g. `fix: short summary (Fixes #66)` so the PR is linked and discoverable. Without it, reviewers have to open the description to see which issue it fixes.
- **Signed-off-by must say "Deepak Jain", not "dejain".** `git commit -s` uses the committer identity (git config `user.name`). If `user.name` is "dejain", the trailer becomes `Signed-off-by: dejain <...>`. Always give the user the commit command with `-c user.name="Deepak Jain" -c user.email="deepujain@gmail.com"` and `--author="Deepak Jain <deepujain@gmail.com>"` so both Author and Signed-off-by show the real name. GitHub username is **deepujain**.
- **Build then test before commit.** Run build (if TypeScript in `nemoclaw/` changed): `cd nemoclaw && npm install --ignore-scripts && npm run build && cd ..`. Then run `npm test` from repo root. Fix any failures before giving commit commands.
- **Update test expectations when behavior changes.** If the fix changes something that already has a test (e.g. image mapping in `getImageForModel`), update the test’s expected value; do not leave the test asserting the old behavior. Add new tests when the change introduces logic that should be covered.
- **Agent runs commit and push directly.** Always use the correct flags: `-c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" commit -s -S --author="Deepak Jain <deepujain@gmail.com>"`. The `--no-verify` flag prevents local hooks from adding attribution and skips unavailable pre-commit hooks. After committing, verify with `git log -1 --format='%B'` that no tool-attribution trailer appeared.
- **PR body:** Summary, Changes (file + what changed), Testing, Evidence it works, and `Signed-off-by: Deepak Jain <deepujain@gmail.com>`. "Fixes #NN" in the body so merging closes the issue. See [PR #81](https://github.com/NVIDIA/NemoClaw/pull/81) for a good example.
- **Issue triage must include linked development.** Before starting an issue, read the issue comments, linked PRs, and referenced commits. If there is already an active PR for the same fix, skip the issue or work on that PR only.
- **Duplicate checking needs keyword search, not just issue-number search.** Search PRs by issue number, title keywords, error strings, and affected subsystem/file names before opening a PR.
- **Open-PR awareness includes file overlap.** Even when the user asks about a specific set of PRs, note other open PRs that touch the same files if that overlap is likely to matter for rebases, conflicts, or duplicated effort.
- **"Possibly related open issues" bot comments are usually FYI.** They link the PR back to the issue; they do not, by themselves, mean a duplicate PR already exists. Treat them as informational unless another PR is explicitly referenced.
- **If the linked issue is closed as duplicate, recommend PR closure.** For open PR maintenance, always check the linked issue state and comments. If the issue was closed as a duplicate or QA verified the same behavior fixed by another merged PR, say that clearly and recommend closing the PR instead of continuing to keep it current. Only continue the branch if a reviewer says they still want the extra hardening or follow-up change.
- **Evidence is part of the recipe, not an optional extra.** PR bodies should include an `Evidence it works` section. Do not repeat that evidence in a top-level comment after every follow-up push; include only the material final evidence in the single goal-completion receipt when one is useful.
- **PR comments are not the place for local-only noise.** Do not mention unrelated local environment failures, sandbox/network quirks, or worktree setup problems in GitHub comments unless they are the actual blocker a reviewer needs to understand. Put that detail in the PR body or user handoff instead.
- **Environment-sensitive issues need environment-sensitive proof.** For installer, runtime, container, onboarding, network-policy, and integration bugs, do not claim success from unit tests alone when the reported failure happens in a fuller workflow.
- **Custom Dockerfile/build-context changes need security parity checks.** When touching `nemoclaw onboard --from` or Docker build-context staging, compare the runtime include/exclude filter against the repo `.dockerignore` security patterns. Credential-like files and directories (`.env*`, `.ssh/`, `.aws/`, `.netrc`, `.npmrc`, `secrets/`, key/cert files, service-account JSON, etc.) should not be staged silently. Add tests for the actual behavior: warning before copy, ignored files absent from the staged context, invalid `--from` inputs rejected clearly, and temp build context cleanup on staging failure.
- **Do not raise AI-only PRs.** If the fix is based only on reading code or issue speculation, stop and validate it before opening the PR.
- **Changes on the wrong branch:** If the fix was made on another branch, stash only the relevant files (`git stash push -m "description" -- file1 file2`), sync with upstream, checkout main, pull, create the correct branch, then `git stash pop`. Commit only the fix files (do not add `package-lock.json` or `PR_NNNNN_body.md`).
- **One fix, multiple issues:** When the same change addresses another issue, say so in the PR summary and closing line: e.g. "Fixes #54. Also addresses #32 (README one-liner when nvidia.com/nemoclaw.sh is 404)."
- **Testable logic: extract and add tests.** When adding logic that's hard to test end-to-end (e.g. SSH + parsing), extract a **pure function** (e.g. `parseDashboardUrlFromOutput(output)`), export it for testing, and add unit tests in a new `test/<module>.test.js`. Integration paths can stay untested.
- **Installer/README-only changes:** No new unit tests required; say so in the PR body. Always run `npm test` to ensure nothing regressed.
- **Commit command: `-c` on `git`, not on `commit`.** Use `git -c user.name="..." -c user.email="..." commit -s ...` so the config applies to the single `git` run. Putting `-c` on `commit` can conflict with `-m` and produce "fatal: options '-m' and '-c' cannot be used together". Keep the commit (and PR) title concise to avoid truncation in the UI.
- **Always sync from upstream before starting.** Run `git fetch upstream && git checkout main && git pull upstream main` before creating the feature branch so the fix is based on the latest main. Do not create the branch or make code changes until main is updated.
- **Own permitted integration and publication.** Execute the allowed method and verify the remote result; do not infer authority to rewrite published history from a repair request. Follow §6 and §8.3–8.4.
- **Prefer `gh` for allowed PR comments.** When the goal-gated communication policy permits a comment, run `gh pr comment` directly if `gh auth status` is healthy. A rebase or push alone does not justify a comment. If auth is unavailable, give the final comment as plain text in chat for the user to paste.
- **Open PR conflict resolution (§8).** When the user shares an open PR link, follow §8: investigate, resolve valid findings, validate, integrate only when permitted, and publish under the upstream contract. Do not draft or post a top-level progress comment; provide a final receipt only when the goal-gated communication rule permits it.
- **Check conflicts and CodeRabbit applicability.** Read the PR and scheduled review bodies/threads, classify findings, and repair valid candidate-owned defects. Integrate the actual base only under current upstream policy; being behind alone is not a conflict.
- **Classify CodeRabbit findings.** Repair valid in-scope defects; explain false positives, duplicates and advisory no-change decisions with evidence. Do not amend published history or add unrelated changes merely to satisfy a suggestion.
- **Multi-commit rebases can re-break the same file twice.** If two branch commits both touch `src/lib/debug.ts`, `src/lib/debug.test.ts`, or another hot file, the first conflict resolution may not be the last one. Watch the rest of the replay, then run focused validation before pushing so a leftover conflict marker or stale hunk does not sneak through.
- **Current `main` vs GitHub UI state: verify locally.** After rebasing an open PR, use `git merge-base --is-ancestor upstream/main HEAD` to confirm the branch really contains current `main`. GitHub can still show `BLOCKED` for normal review/check reasons even when the stale-branch problem is already solved.
- **Align the validator's local base ref in fork worktrees.** `npm run validate:pr` compares against local `origin/main`, while the trusted canonical comparison ref may be `upstream/main`. After fetching both remotes, verify those tracking refs before validation. If local `origin/main` is stale, update only the local tracking ref with `git update-ref refs/remotes/origin/main refs/remotes/upstream/main`; otherwise repository budget checks can fail because the old merge base predates the check itself. Do not push this tracking-ref update to the fork.
- **Green checks are not the same as no review feedback.** A PR can show only passing checks while a human review body has new security concerns, scope questions, or follow-up test requests. For open-PR maintenance, always read `reviews` and `comments`, not just `gh pr checks`, before reporting "all clear".
- **Keep `gh pr comment` bodies shell-safe.** Use plain single-quoted text or a `--body-file`; avoid backticks and command substitution in the shell command itself.
- **`gh` can work even when the GitHub app cannot.** If app-based PR creation or commenting fails with repo permission errors (for example `403 Resource not accessible by integration`), check `gh auth status` from the current shell and fall back to `gh pr create`, `gh pr view`, `gh pr checks`, and `gh pr comment` before giving up.
- **Check `gh auth status` in the same environment you plan to use.** Do not assume the user's terminal auth state and the agent shell auth state are identical. If `gh` looks unauthenticated from the agent shell, say that explicitly and prefer a retry once auth is confirmed healthy.
- **Worktree test setup may need shared dependencies.** When using isolated worktrees, it is acceptable to symlink `node_modules` from the main clone to run local verification. Do not commit the `node_modules` symlink, and do not commit incidental lockfile churn caused by dependency setup in a worktree.
- **Be explicit about pre-existing test failures.** If full `npm test` fails for unrelated reasons, list the exact failing files/tests in the PR body and pair that with the focused passing check for the touched code path.
- **Keep PR-body disclosure separate from PR-comment disclosure.** It is fine to document unrelated local failures in the PR body when honesty requires it. The single allowed goal-completion comment should mention only the material final change, relevant passing checks, and the human action now possible.
- **Do not invent CodeRabbit release-note blocks.** PR bodies should remain human-written. CodeRabbit may add its own auto-generated walkthrough or summary comments after PR creation, and the exact format can vary by run/config. The agent should not paste fake or guessed CodeRabbit blocks into the PR description.
- **Verified commit signing is required.** Use the current signing setup and `-S` for new commits. Verify GitHub recognizes the signing key. If an already published commit is unverified, report the exact failed signature gate and use upstream-authorized recovery; do not silently amend/force-push its history.
- **Verify published commits.** Check local signatures and GitHub verification independently. Do not rewrite a published stack to repair signatures under the current ancestry-preserving contract; obtain the applicable recovery decision and keep the readiness gate blocked.
- **Build before dist-based tests, not beside them.** Tests that import `../dist/**` need `npm run build:cli` to finish first. Parallel build/test execution can create a false missing-module failure.
- **Keep tests in the right lane.** Current NemoClaw guardrails reject top-level tests that construct `dist/lib/**` paths. Move genuine compiled-output coverage under `test/package-contract/**`; otherwise use source imports and focused helper tests.
- **Treat committed reviewed-runtime bundles as qualified release inputs.** A source manifest fix is incomplete when agent images copy a committed bundle directly, but regenerating that bundle can also change protected image inputs. Run the owning bundle check first, then the full repository gate. If `pi-qualification-receipt-refresh` fires, do not commit a locally regenerated bundle until one workflow run publishes both architecture images, both qualification receipts, and the matching receipt authority digests. Keep drift coverage behavioral; the zero source-shape budget rejects raw tests that read the committed bundle solely to search for source text.
- **Refresh every integrity binding when protected script bytes change.** If an image-build or packaged-runtime script is pinned by SHA-256 in Dockerfiles, manifests, or cache metadata, compute the digest from the exact checked-in bytes, update every consuming binding, and add or run a contract that asserts both the digest and the expected binding count. Merged #11338 showed that updating the script without both Dockerfile pins blocked both architecture publishers before their tests could run.
- **Parallelize tests only across proven isolated cases.** Before adding `concurrent` or increasing Vitest concurrency, prove each case owns separate homes, ports, files, and mutable environment; move shared fixture variables into the child process when needed. Record one controlled serial baseline and multiple bounded concurrent runs, including a shuffled run when ordering could hide interference. Merged #11343, #11348, and #11337 used this pattern to retain assertions while reducing test time.
- **Cache expensive patched fixtures as immutable sources, not shared case state.** Build the expensive fixture once only when its cached content remains immutable. Give every case an isolated recursive copy, rebind embedded managed paths to that case root, and retain suite-level cleanup. Benchmark the same focused workload before and after; when concurrency also changes, include a bounded shuffled run. Merged #11502 and #11545 used these boundaries to reduce suite time without sharing mutable homes or registries.
- **Do not grow docs/UX PRs with tests by default.** Maintainers have called out contributor-agent PRs that add test churn to simple docs or UX updates and then break CI. For docs/copy/UX-only work, keep the diff in that surface unless a reviewer explicitly asks for coverage.
- **Check stale generated `dist` siblings before patching unrelated type failures.** If a rebuilt directory export exists but typecheck still reads an older sibling file, remove only untracked stale generated artifacts, rebuild, and rerun typecheck.
- **Do not batch-rebase multiple PR branches in a shell loop.** Rebases with conflicts cannot be resolved automatically in a script. Handle each PR independently: inspect policy and evidence, integrate only when permitted, validate, and execute guarded publication with remote readback.
- **Prefer `gh`, but check auth first.** Use `gh` for issue discovery, PR creation, PR inspection, checks, and PR comments when `gh auth status` is healthy. If `gh` auth is invalid or unavailable, say that explicitly and fall back to web fetch plus deep links.

---

## Trigger phrases

Say one of these so the agent applies this skill:

- **"repair"** or **"pulsar repair"** - build the NemoClaw readiness matrix and repair every contributor-owned open-PR item without opening a new PR.
- **"launch"** or **"pulsar launch"** - run PR Repair first, then fill eligible missing slots.
- **"sweep"** - compatibility alias for `repair` when the active context identifies NemoClaw.
- **"sweep and replenish"** - compatibility alias for `train`.
- **"deep batch"** - pick 10 substantial NemoClaw issues by default and run the full PR recipe end-to-end for each.
- **"Pick the next NemoClaw issue and do the full PR recipe."**
- **"Next NemoClaw PR: find an issue, implement, and prepare branch, commit (with sign-off), and PR."**
- **"Follow the NemoClaw PR recipe."**
- **"Contribute to NemoClaw."**
- **"Fix conflicts on this NemoClaw PR: <link>"** (triggers §8  - open PR conflict resolution)
- **"Update this NemoClaw PR: <link>"** (triggers §8)

---

## Summary

| Where | What |
|-------|------|
| **Issues** | [NVIDIA/NemoClaw issues](https://github.com/NVIDIA/NemoClaw/issues). Pick an open, well-scoped issue (#NNNNN). |
| **Local** | Repo at `/Users/dejain/nvidia/oss/worktrees/nvidia/nemoclaw`. Set upstream, branch from **main**, implement, **run tests** and update/add test expectations when applicable (§4), then commit and push directly (§5–§6). |
| **Commit / Push** | Agent runs directly: `-c user.name="Deepak Jain" -c user.email="deepujain@gmail.com" commit -s -S --author="Deepak Jain <deepujain@gmail.com>"`. Verify no tool-attribution trailer after commit. |
| **PR** | Prefer `gh pr create` from fork branch to **NVIDIA/NemoClaw** main. **Title:** include issue number, e.g. `fix: short summary (Fixes #66)`. Use `PR_NNNNN_body.md` as `--body-file`, and include Testing plus **Evidence it works**. If `gh` auth is unavailable, provide the deep link and PR body path. |
| **Open PR fix (§8)** | When the user shares an open PR link: inspect it with `gh` when available, use that existing PR branch, resolve valid findings, validate, integrate only when permitted, and publish under the upstream contract. Keep progress off the PR; post at most one material completion receipt only after the defined readiness goal is reached. |
