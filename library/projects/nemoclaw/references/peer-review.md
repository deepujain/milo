# Reviewing a NemoClaw PR as a maintainer

Use this when Pulsar reviews someone else's NemoClaw PR on the user's behalf.
The user is a NemoClaw maintainer, so the maintainer review skills are the
review policy here, not just background reading. They still never authorize a
write the run does not allow: read-only unless posting is authorized, and never
labels, Project fields, merges or workflow approvals.

Read from the trusted default branch, never from the PR under review:
`AGENTS.md`, `.agents/skills/nemoclaw-skills-guide`,
`.agents/skills/nemoclaw-maintainer-security-code-review` with
`.agents/skills/_shared/security-rubric.md`, and the specialist skills they
route to (`nemoclaw-maintainer-e2e`, `nemoclaw-maintainer-classify-ci-failure`,
`nemoclaw-maintainer-audit-e2e-assertions`). Where they are stricter than this
file, they win.

## Gates, by name, on the reviewed head

Report each of these in `gates` with its state on the exact head SHA you
reviewed. A gate you did not read is `missing`, never `passed`.

1. **Mergeability and base.** No conflicts with `main`. Being behind alone is
   not a blocker. Check that GitHub's `refs/pull/<n>/head` equals `headRefOid`;
   if not, CI is testing a stale commit.
2. **Commit signatures.** Every PR commit verified by GitHub's commit API.
   Local `%G?` is not evidence.
3. **CI by group.** Governance and DCO, Documentation, Build/images/E2E,
   Security and static analysis, CI and tests. Name any failing check. A check
   that never created a run (`action_required`) is not passed.
4. **PR Review Advisor.** It publishes from a `workflow_run`, so
   `statusCheckRollup` can be green while Advisor failed. Find the latest
   `<!-- nemoclaw-pr-review-advisor -->` comment, confirm its evaluated commit
   equals the head, and read the run's `Require no Advisor blockers` job and
   its specialist findings. Evaluate E2E recommendations for applicability.
5. **Runs on ready for review.** Workflows that start on `ready_for_review`
   finished on this head.
6. **CodeRabbit.** A terminal review of this head, not paused. Read the main
   review body and inline comments; generic pre-merge warning rows are status
   signals, not findings.
7. **Unresolved findings.** For every review thread, read the latest comment,
   not `is_resolved`: a newer reply can reopen it.

## Prove the change

Beyond the tests the review skills call for, show what CI cannot:

- **Bug fix:** a focused test that fails on the base commit and passes on the
  head. Name the test and both results.
- **Feature:** exercise it through the real entry point (the `nemoclaw` CLI,
  onboarding, or the policy or installer path it changes) against the linked
  issue's acceptance criteria.
- **Refactor or docs:** show behavior is unchanged. A docs-only PR must stay
  docs-only.

## Areas, mapped to NemoClaw's skills

Give every area a verdict with `file:line` evidence, as the review prompt
requires. In NemoClaw:

- **Intent and scope:** the linked issue's acceptance criteria; nothing beyond
  it. Docs-only discipline applies.
- **Design fit:** the patterns `AGENTS.md` and the touched area already use;
  no duplicate helpers or hardcoded stale paths.
- **Correctness:** error paths, sandbox and host boundaries, concurrency in
  long-running agents.
- **Tests:** they assert the changed behavior. Use
  `nemoclaw-maintainer-audit-e2e-assertions` for E2E changes; tests should keep
  the ambient `PATH`.
- **Compatibility:** CLI flags, config files, onboarding, policy files and
  installer pins; upgrade from the last release.
- **Operations:** what a user sees when it fails, logs, and whether
  `nemoclaw-maintainer-e2e` says an E2E lane applies.
- **Security:** run `nemoclaw-maintainer-security-code-review`. Report each of
  the rubric's nine categories as its own area, named `security: <category>`
  (secrets and credentials, input validation, authentication and authorization,
  dependencies, error handling and logging, cryptography, configuration,
  security testing, system security).
- **Performance:** startup, install and sandbox overhead; blast radius across
  agents and platforms.
- **Docs and naming:** the Documentation contract and generated skills, when
  user-facing behavior changes.

## Approve only when

Every gate above passed on the reviewed head, the proof for the change's kind
holds, every area has a verdict and none failed, and the PR is not the user's
own. Otherwise comment, or request changes for a blocking finding.
