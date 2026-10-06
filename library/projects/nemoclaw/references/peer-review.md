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

## Read the PR's base first

NemoClaw has more than one branch line. `main` carries CodeRabbit, the PR
Review Advisor and the `CI / Pull Request` workflow. Other lines, such as `v1`
(the NemoClaw v1 rewrite), have their own ruleset and workflows and may run
neither CodeRabbit nor the Advisor. Take the gates from the PR's `baseRefName`:
read `repos/NVIDIA/NemoClaw/rules/branches/<base>` and the workflow and
`.coderabbit.yaml` files at `?ref=<base>`. A bot or workflow the base does not
configure is `not-applicable`, with "not used on <base>" as its detail. It is
never `pending` or `missing`, and it never blocks approval.

Check whether the user covers that line before writing a comment. When nobody
requested the user's review, the user is not assigned, and the PR targets a
line the user does not work on (the user does not work on `v1`), set
`outsideArea` and leave the comment empty. The review still runs, so the
verdict is there if the user wants it.

## Gates, by name, on the reviewed head

Report each of these in `gates` with its state on the exact head SHA you
reviewed. A gate you did not read is `missing`, never `passed`.

1. **Mergeability and base.** No conflicts with the PR's base. Check that
   GitHub's `refs/pull/<n>/head` equals `headRefOid`; if not, CI is testing a
   stale commit. Being behind is not a code finding. When the base ruleset
   requires an up-to-date branch (`strict_required_status_checks_policy`),
   report it as merge readiness `update-branch`, and compare the new base
   commits with the PR's changed files: name any overlap, because those files
   need a re-check after the update.
2. **Commit signatures.** Every PR commit verified by GitHub's commit API.
   Local `%G?` is not evidence.
3. **CI by group.** Governance and DCO, Documentation, Build/images/E2E,
   Security and static analysis, CI and tests. Name any failing check. A check
   that never created a run (`action_required`) is not passed.
4. **PR Review Advisor** (when the base has `pr-review-advisor.yaml`). It
   publishes from a `workflow_run`, so
   `statusCheckRollup` can be green while Advisor failed. Find the latest
   `<!-- nemoclaw-pr-review-advisor -->` comment, confirm its evaluated commit
   equals the head, and read the run's `Require no Advisor blockers` job and
   its specialist findings. Evaluate E2E recommendations for applicability.
5. **Runs on ready for review.** Workflows that start on `ready_for_review`
   finished on this head.
6. **CodeRabbit** (when the base has a CodeRabbit config or CodeRabbit already
   reviewed this PR). A terminal review of this head, not paused. Read the main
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

## Decide: code verdict and merge readiness

Approve when the proof for the change's kind holds, every area has a verdict
and none failed, no applicable gate shows a problem in the change (a check the
change breaks, an unresolved valid finding), and the PR is not the user's own.
Otherwise comment, or request changes for a blocking finding. Gates the base
does not use never count against approval.

Merge readiness is reported separately in `merge`: an approval can still say
"update the branch first". An approval never merges, and on lines whose
ruleset needs no approving review it is a signal to the author, not a gate.

## Write the comment about the change

Lead with what the PR fixes and whether the approach is right for NemoClaw:
why it is the right shape, who it affects, and what changes for existing
configs or users. Then any findings with `file:line`. Then one sentence on how
it was verified, such as reproduced on the base and gone on the head through
the `nemoclaw` CLI. End with a merge-readiness line only when the author has
something to do, such as updating a branch whose new base commits touch the
same files.

Keep out of the comment: test counts beyond one short clause, ruleset numbers,
full SHAs, bot status, gates that do not apply, and maintainer-only to-dos.
When the author is a maintainer or team member, never tell them what "a
maintainer" must do.
