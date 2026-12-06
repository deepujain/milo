# Check-cycle economy

Use this reference during Repair, Goal, Autopilot and Chain on every project
whose PR checks are expensive: many workflows, chained image and E2E stages,
secret-gated lanes, or bots that review the whole diff on every push. A push
restarts all of it, so the cheapest correct next action is usually not a
commit. The project adapter supplies the facts this reference asks for; current
repository policy and explicit maintainer direction win over both.

## 1. Choose the smallest action that can turn the gate green

Classify every failed, cancelled or skipped job before acting, from its own
log on the exact head:

| Class | Evidence | Action |
| --- | --- | --- |
| PR-caused | The failure exercises the changed boundary or reproduces locally | Fix in code, batched with every other fix |
| Flake or infrastructure | See section 3 | Rerun that run's failed jobs once |
| Downstream victim | The job failed or skipped because an upstream job it waits on failed | Rerun the upstream job only (section 2) |
| Secret or trust gate | The lane cannot receive its credential or runner on this PR (section 6) | Produce substitute evidence; no rerun, no commit |
| Base-branch | The same failure reproduces on the current base | Record it; no code change in this PR |

Rerun with the narrowest supported operation, for example
`gh run rerun <run-id> --failed` for one workflow run, or `--job <job-id>` when
only one job needs it. Never push an empty, whitespace or "retrigger" commit
to restart checks, and never rerun a whole workflow when one job failed. Obey
any project rule that withholds reruns from a lane (for example a reviewer or
Advisor lane whose rerun needs maintainer direction).

## 2. Map the workflow graph before rerunning

Know which workflows wait on others: image build, then publication, then the
E2E jobs that consume the published image, then any `workflow_run` evaluators.
When a downstream job failed or skipped because its upstream did, rerun the
upstream job and then watch. A completed upstream usually starts the waiting
workflow on its own; a manual rerun of the downstream run either duplicates it
or is refused as already running. Record the graph in the project adapter the
first time it is learned.

## 3. Recognize a flake from history, not hope

A job is a flake candidate when the same job passed on the PR's recent heads,
or passed on its sibling platform or architecture on this head, and its log
shows an error outside the changed boundary (timeouts, approval races, registry
or runner trouble). Rerun such a job once. If it fails again with the same
signature, treat it as real: read the full log, reproduce, and fix or escalate.
List known flaky jobs and their signatures in the project adapter so the next
round classifies them without re-investigating.

## 4. One push per round

Collect every actionable finding first: failed jobs, review threads, bot
findings, growth or lint guardrails, conflicts. Fix them all, run the local
gates over the whole batch, and push once. Do not push while a round's checks
are still producing findings that the same push could have carried. Do not
merge the base just because it moved; integrate only for a conflict, a
dependency, a required up-to-date rule or the requested final gate, because
each merge restarts the full matrix.

## 5. Run CI's own guardrails locally before the push

Before pushing, run the repository's hooks and every cheap guardrail CI would
run: file-size and growth budgets, governance and commit-message lint, PR body
or session-report validators, formatting, typecheck and the focused tests for
the changed files. Never bypass hooks (`--no-verify` or equivalent). When a
budget fails, move or fold the new coverage instead of raising the budget. When
a validator needs a toolchain the machine lacks, run it in a container from the
project's toolchain image rather than skipping it. The adapter lists the gate
commands and any host quirks needed to run them. On external projects, the
[execution guardrails](execution-guardrails.md) limit this to the changed files
under a hard timeout; never run the full pre-push stage locally.

## 6. Know the lanes a PR can never turn green

Some lanes receive a secret, a self-hosted runner or a maintainer trust grant
only on the default branch or for admitted candidates. Identify them from the
workflow conditions, not from the failure. For each one, record the substitute
evidence reviewers accept (a local or remote run of the same check on the
exact head, with redacted logs) and the event that runs it for real (for
example the post-merge default-branch push). Do not rerun such a lane hoping
the secret appears.

## 7. Keep a tested live E2E recipe

For projects with live E2E, keep in the adapter the exact command, the
required environment variables, the endpoint and the credentials it needs, and
the inputs that select the workload under test. Before a long live run,
preflight the inputs that cost the most to discover late: probe the inference
endpoint and each candidate model with the real key (a 404 usually means the
model is not available to that key, a 401 the wrong endpoint, a 503 an
overloaded model; pick a reliable one), and confirm that the image or workload
source is the one the PR changed. Update the recipe whenever a run teaches a
new requirement.

## 8. Prove the change with the narrowest check

When a full target run fails in a step unrelated to the PR's boundary, run the
specific check that exercises the change on its own, on the exact head, and use
that as the evidence. Keep the unrelated failure as a separate, named
observation; do not present the narrow run as the full target passing.

## 9. Own the remote test machine

When validation needs a remote host, record how to reach it under current
access rules (for example `exec` and `copy` when SSH is blocked), re-check its
login before each batch of commands, keep secrets in files with owner-only
permissions on both ends, and never print them. Report the machine's hourly
cost when it is created, and at every handoff ask whether to stop, delete or
keep it.

## 10. One evidence receipt per reviewer ask

Map each reviewer request to the proof that satisfies it: commit, run link or
redacted log excerpt, exact head. Scrub every secret pattern before writing.
Post at most one evidence comment, only when the user or project policy
authorizes it, and edit it rather than appending new ones when the result
changes.

## 11. Verify the review gate, not just the checks

Read the requested reviewers and compare them with the reviewer the user or
maintainers named; an auto-requested reviewer is not necessarily the owner.
Count unresolved bot and human threads as open stations. For each one, decide
between a code change (batched into the round) and a reply that resolves it,
and ask the user only when the choice is a design decision.

## 12. Approvals up front, quiet polling

Name every step that needs user approval in the current host (reruns, remote
execution, credential use, posts) before starting them, so the user can grant
them together. Poll with long intervals and only the jobs that decide the
round; report once when the round settles, not on every poll.

## 13. Detect a round loop that is not converging

Before each repair round, compare its findings with the previous rounds'.
When three or more consecutive rounds fix variants of the same behavior (new
input shapes, new call notations, new file kinds, another edge case of one
classifier or rule), stop patching cases. Write down the general rule the code
must implement, state it in one sentence, rework the implementation once
against that rule, and prove it with a table-driven test whose rows include
every variant earlier rounds found plus the obvious unseen neighbors. Push that
as one round. If the rule itself is disputed, it is a design question: ask the
reviewer or maintainer, and stop adding cases until it is answered.

## 14. Fence the scope every round

At the start of each round, compare the files and subsystems the PR now
touches with the linked issue's stated failure. When a fix would pull in an
unrelated subsystem (storage, another runtime, migrations, docs for another
feature), prefer the narrower fix. If the extra work is truly needed, say so
in the handoff and ask whether it belongs in a separate issue instead of
growing the PR. A merge from the base that drags in unrelated adaptation work
counts toward this check.

## 15. Weigh a review-bot finding against the round it costs

Review bots such as CodeRabbit can be challenged. A bot finding is a claim to
judge, not an order. Before acting on one, decide two things: does it show a
real defect on the changed path, and is fixing it worth a full round of checks?

- **A green head stays green.** When every gate is green on the head and the
  only new item is a minor, nitpick, optional or "quick win" bot finding, do
  not start a round for it. Reply once on its thread with the code path and the
  test that covers it, and ask for a concrete failing input if the bot
  disagrees. Record an improvement worth keeping as a follow-up in the handoff,
  not as a push.
- **Ride along, or leave it.** Fix a minor bot finding in code only when a push
  is already needed for another reason, the fix stays inside lines the PR
  already changes, and it does not touch a security, recovery or other
  sensitive path that a reviewer gate judges closely. Run the local gates and
  the reviewer prompts against it before that push, like any other fix.
- **A round of its own needs a defect.** Fix a bot finding as its own round
  only when it is a demonstrated defect: a failing input, a broken caller, or a
  security or data-loss risk. The bot's severity label helps, but the evidence
  decides.
- **Outside the diff is out of scope.** A finding on lines the PR did not change
  is answered, not fixed. Open a follow-up only when it is a real defect.
- **Count the cost.** Every push restarts the checks, image builds, review bots
  and reviewer gates, and a small change on sensitive code can draw new
  findings that cost several more rounds. When unsure, answer the bot and keep
  the green head.

## Adapter fields

A project adapter for an expensive check cycle declares:

- **Workflow graph:** which workflows and jobs wait on which.
- **Known flaky jobs:** job name, signature and the evidence that marks it a flake.
- **Rerun rules:** lanes that may be rerun freely and lanes that need maintainer direction.
- **Secret or trust-gated lanes:** the condition, the substitute evidence and the event that runs them for real.
- **Local gate commands:** each guardrail CI runs that can run locally, with any host quirks.
- **Live E2E recipe:** command, environment, endpoint, model preflight and workload source.
- **Remote host notes:** access route, login behavior and cost.
