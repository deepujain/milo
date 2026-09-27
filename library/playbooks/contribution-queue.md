# Contribution Queue Playbook

Use the [shared command contract](../references/commands.md) to select scope.
`fill` repairs existing PRs and fills eligible slots; `train` explicitly runs
Repair → Learn → Fill. Repair and its plain `sweep` alias create no new PRs.
Status uses read-only live inspection and must not execute this playbook's
mutation steps. Legacy aliases retain the scope defined by the command contract.

If no target/cap is configured, use 5 unless current project policy sets a lower
maximum. Read the canonical [output contract](../references/sweep-output-contract.md)
before work begins.

## Requested phases

Train runs all three phases in order. Fill repairs first, records lessons from
the work, then fills eligible slots; legacy replenishment aliases retain their
bounded learning scan. Repair runs existing-PR maintenance only and may capture
lessons from those repairs. Do not add an unrequested phase. Runtime identifiers
and the receipt's `Replenish` row remain stable and represent Fill.

The agent owns continuation within the same run. If a qualified issue has been
selected for a missing slot, continue through implementation, validation, fork
push, PR creation, and remote verification without asking the user to reissue
the sweep or direct ordinary next steps.

| Step | Every tick |
| --- | --- |
| **PR Repair** | Inspect every open authored PR, build the canonical readiness matrix, execute all contributor-owned next actions, and refresh the matrix. Rebase stale branches, **resolve merge conflicts**, fix CI and review findings, rerun revision-bound gates, and push signed commits. Fan out independent PRs in isolated worktrees when parallel execution is available. |
| **Learn** | Bounded scan: review threads, CI failure shapes, CodeRabbit/Greptile/pre-commit-ci and other bot feedback; departed and peer PRs (merged and closed-without-merge). Adopt durable lessons → project learning log and/or project skill when evidence-backed |
| **Replenish** | Advance every missing slot through the full issue screen and contribution recipe, publishing qualified work up to the live project maximum or recording a source-backed blocker. |

For `pulsar repair`, complete the PR Repair row and report Replenish as `Not
requested`; when the queue is below target, the matrix's next action is
`pulsar fill <project>`. For `pulsar train`, continue through all three rows without
waiting for another user prompt.

Then read the project queue policy, current contributor limit, project skill, and
the latest learning log. Refresh limits from live repository policy before
creating work. Use the GitHub access ladder: integration first, authenticated
`gh` after an integration `403`, then public web pages for read-only evidence
if neither authenticated path works. When device login is authorized, start
and complete it yourself; after the device connects, re-check `gh auth
status` in the execution environment and retry the exact operation. Verify
Git transport independently: configure HTTPS with `gh auth setup-git` when
appropriate, and if an OAuth token rejects a workflow-bearing push, probe
the configured fork SSH remote before requesting broader token scope.

## Multi-project sweep orchestration

For multi-project Repair, Fill or Train, the main
agent must launch one independent local subagent per project in a single
parallel delegation step. Each project subagent owns its complete ordered
lifecycle, executing only phases authorized by the selected command:

1. Load the Pulsar skill, relevant engineering principles and decision rules,
   this playbook, PR maintenance and continuous-learning guidance, the project
   adapter, queue policy, learning log, and current repository instructions.
2. Create or refresh a project-scoped task artifact with an observable
   completion gate and isolated checkout/worktree boundaries.
3. **Maintain:** reconcile departed PRs and fully maintain every authored open
   PR. Inspect live heads, conflicts, signatures, review bodies, latest inline
   thread replies, human and bot comments, CI checks, and raw failure logs.
   Rebase, resolve conflicts, make code/test changes, run project validation,
   commit and push only to the contributor fork, then reply, react, resolve,
   and re-read the exact new head as project policy permits.
4. **Learn and improve:** scan bounded own and peer outcomes, classify evidence,
   update the narrowest skill/log only for a durable lesson, and validate the
   instruction change.
5. **Replenish:** evaluate every eligible missing slot independently. Perform
   complete issue, linked-development, overlap, policy, and evidence screening;
   publish qualified contributions until the lower of the configured target/cap
   and live contributor maximum is reached. Do not invent a time-based
   publication limit.
6. Draft and validate the canonical Markdown receipt required by the
   [sweep output contract](../references/sweep-output-contract.md), including
   its exact readiness categories, Repair/Learn/Replenish phase table,
   receipts, and external blockers. Return the receipt and evidence to the main
   agent, which presents the readiness matrix by default and renders an image
   only when explicitly requested. The fixed-width operational log is not a substitute.

The main agent is the coordinator and integrator. It must not run a serial
all-project Maintain pass before delegation, because that splits ownership,
duplicates Git operations, and makes the later project agent inherit mutable
state it did not produce. The main agent:

- writes complete delegation briefs and assigns one isolated project boundary
  to each subagent;
- waits for every project receipt, reviewing it against live repository
  evidence and the completion gate;
- resumes or restarts a stopped, failed, or incomplete project subagent instead
  of silently omitting that project;
- performs only cross-project integration and safe repair that cannot remain
  project-local; and
- appends one combined summary after every project lifecycle is complete or has
  a concrete external blocker.

Before delegation, create one run ID and prepare every project runtime with
`scripts/sweep-runtime.sh prepare <run-id> <project>`. Include the run ID in
every brief. Project owners
must write phase checkpoints and use their emitted `TMPDIR` and isolated
`PULSAR_SWEEP_OUTPUT`; helpers must not write the global summary log.

The coordinator must distinguish queued from running work. No startup
checkpoint within three minutes means the owner never started and is replaced
once. Do not describe it as "still running." A started owner gets a 90-minute
hard handoff, one retry per no-progress operation, and at most five minutes of
waiting for external CI or review. On expiry, integrate its partial receipt or
resume token rather than waiting indefinitely.

Run `scripts/sweep-watchdog.py <run-id> --root .pulsar/runs` after the startup
window and again before integration. `REPLACE` means the project owner never
started; `HANDOFF` means the active budget expired. Neither state is a reason
for the coordinator to wait.

Routine cleanup follows the selected platform contract. Clean only verified
sweep-owned paths through the runtime adapter; if cleanup is unavailable,
checkpoint `cleanup_deferred`, retain the ignored artifact, and continue.

Do not call `scripts/sweep-all-projects.sh` as the implementation of a full
sweep. It is a maintenance-only compatibility helper and cannot perform review
repair, learning, replenishment, or subagent orchestration.

1. **Maintain:** Reconcile departed contributions and maintain every authored open PR or
   patch. Resolve every contributor-actionable review, CI, conflict, signature,
   and stale-state item for that contribution. If a safe rebase is needed,
   perform it in an isolated worktree, preserve both the current upstream
   structure and the PR's intended behavior, rerun focused proof, and push with
   `--force-with-lease`. Do not rewrite history while a reviewer is requesting
   an unresolved design decision. An active CI run or external
   review on one PR affects only that PR's health; it must not serially block
   independent work in other available slots.

### Base integration follows repository policy

Use [PR lifecycle and evidence](../references/pr-lifecycle.md) and the selected
adapter before invoking a maintenance helper. Do not run a blanket rebase pass
merely because upstream moved. The actual PR target may be a release or stacked
branch. NemoClaw's legacy rebase helper returns `POLICY_HANDOFF` (exit 3): the
agent must use its current upstream stage skill instead. This is neither a
successful repair nor an external blocker.

### Rebase conflicts are maintain work (not external blockers)

When `mergeable=CONFLICTING`, GitHub shows a conflict banner, or
`sweep-maintain-pr.sh` logs `REBASE CONFLICT`, the sweep is **not done** for
that PR until you resolve it:

1. Check out the PR branch in an isolated worktree (never the only checkout of
   that branch if the main clone already holds it).
2. Integrate the actual PR base using the project-permitted method. Preserve
   published history when required; do not force a rebase onto the default branch.
3. Resolve every conflict hunk — preserve upstream structure **and** the PR's
   intended behavior (typical: keep both upstream changelog bullets and the PR's
   `## Unreleased` entry; keep upstream refactors plus the PR's fix).
4. Complete the merge or permitted rebase, preserving required commit identity
   and signatures (`GIT_EDITOR=true git rebase --continue` for an allowed rebase).
5. Run the project skill's focused validation (tests, lint) on the integrated head.
6. Publish to the fork under the project's conditional-write contract; verify
   the remote head and re-read applicable CI and review state.

Do **not** treat `MAINTAIN #NNNN FAILED` or `gh rebase failed: conflicts` as
"nothing to do on our side." Those mean the bash pre-step stopped; **Pulsar
must finish the permitted integration** before reporting repair complete.
Stop only at the project's actual policy/access boundary or a conflict whose
resolution requires a maintainer design decision; report its next owner.

**Push stale info** means the expected remote state changed. Read the new
commits and preserve them. Follow the project's recovery budget; do not simply
refresh the lease and overwrite the branch. NemoClaw publication stops this
invocation on changed or unknown state. Other projects may allow a bounded retry
after integration and validation. Never use GitHub's rebase endpoint where it
violates signature or history-preservation requirements. Verify the observed head,
actual base and mergeability; zero behind is required only by applicable policy.

### Maintain failure recovery (mandatory — fix then continue)

`sweep-maintain.sh` runs a bash pre-step per PR. **Any line below is a work order,
not a sweep stop signal.** Finish the fix, verify on GitHub, then continue the
same tick (other PRs, Learn, Replenish).

| Log signal | Meaning | Pulsar must |
| --- | --- | --- |
| `REBASE CONFLICT` / `CONFLICT` | Hunks need integration | Worktree → policy-permitted integration → resolve → validate → guarded publication → confirm mergeability |
| `PUSH FAILED` / `stale info` | Publication failed or remote changed | Inspect remote changes; preserve them; apply the project's retry/stop contract and verify the remote head |
| `POLICY_HANDOFF` (exit 3) | Legacy helper cannot execute this project contract | Continue with the upstream stage owner; evaluate whether integration is needed before mutating |
| `push stale — trying gh pr update-branch` | Legacy script is recovering | Verify the method is policy-permitted; inspect outcome and remote history before any retry |
| `gh rebase failed: conflicts` | GitHub agrees there are conflicts | Same as REBASE CONFLICT — manual resolution required |
| `FAILED` (generic) | Pre-step exited non-zero | Read the lines **above** it in `sweep-output.log` for the real cause; fix; re-run maintain for that PR if needed |
| `SKIP` / `clone lock busy` | Parallel maintain on same clone | Serialize: clear stale lock under `.pulsar/maintain-locks/` if pid dead, retry |
| `merge=UNKNOWN` in status | GitHub merge state inconclusive | Use `mergeable` + `behind_by` + CI — do not treat as unhealthy by itself |

**Continue rule:** One PR's maintain failure must not end the project sweep.
Fix it (or record a maintainer-design blocker on that PR only), verify, then
proceed to the next PR and to Learn → Replenish.

**Operational sweep log summary:** At the end of a single-project tick, append
its summary directly. This log artifact is separate from and cannot replace the
user-facing report in the
[sweep output contract](../references/sweep-output-contract.md). During a
multi-project sweep, each project subagent returns its row to the main agent
without writing the global table; the main agent appends one combined table
only after reviewing every receipt. Use
`scripts/sweep-log-summary.sh` (fixed-width box table in the log) with columns:
Project, Open, Healthy, Maintain, Action, Self Learning.

For the combined table, pass each reviewed project receipt through
`--verified-row "project|open|target|healthy|maintain|action|lesson"`. This
preserves stricter project evidence such as maintainer-approval-gated workflow
suites that GitHub omits from the ordinary PR status rollup.

- **Maintain:** state the number of rebases, pushes, conflicts resolved, or that
  no branch update was required. Never append `see tick` or another pointer.
- **Action:** use one or two concrete lines covering work actually completed:
  code/test changes, CI diagnosis or retrigger, human/bot review fixes plus
  replies/reactions, rebases, and replenishment outcomes. Never write
  `see SWEEP line` or make the reader inspect another log entry.
- **Self Learning:** use one or two lines stating the durable lesson and the
  exact skill or learning log updated. If no update was warranted, say
  `No skill update:` followed by the evidence-based reason. Do not point to a
  queue policy in place of the lesson.

Append the final table after all requested phases complete. Train includes Learn
and Fill; Repair records new-contribution work as Not requested.

2. **Learn:** Run the bounded continuous-learning scan (see
   [continuous-learning.md](continuous-learning.md)): inspect review comments,
   CI failures, and automated review bots on your open PRs; inspect departed
   PRs (merged and closed-without-merge) and a bounded peer sample. Update the
   project skill or learning log only when the evidence is durable and
   project-specific.
3. **Replenish:** Count authored open contributions against the configured
   target/cap, or default target of 5, and the hard maximum. For every missing
   slot, independently screen issues and linked development:
   read each issue body and comments for explicit PR links; search open PRs by
   issue number, distinctive title phrases, error text, and affected paths; and
   inspect any likely match's state, files, and reviews. Then implement the
   narrow qualified candidate and validate it. Immediately before publishing,
   query the live authored open queue and current contributor maximum. Publish
   each independently validated candidate until the lower of the configured
   target/cap and live maximum is reached, then inspect every new head's review and
   CI state. Report exact blockers for unavailable slots; do not present local
   work as an open contribution.

## Replenishment invariants

- A rejected, stale, duplicate, ambiguous, or maintainer-owned candidate is
  evidence about that candidate only. Immediately screen the next candidate;
  it is never a reason to end a sweep while slots remain.
- Do not wait for CI, review, or merge of one contribution before researching,
  implementing, validating, or publishing another independent contribution.
  Stop publication only at the configured target/cap, live project maximum, or
  an explicit repository policy gate.
- A failing, rerunning, conflicted, or review-blocked authored PR is its own
  maintenance workstream, not evidence that the whole queue is unhealthy.
  Continue filling independent slots after its safe maintenance action is done.
- Before ending below the target/cap, record the complete candidate set screened
  in this run and each concrete disqualifier. "Need maintainer direction" is not
  a queue-wide blocker; continue screening independent work.
- Stop below the target/cap only for a verified project/contributor maximum, no
  remaining qualified non-overlapping candidates after the complete screen, or
  a blocking authority/environment condition that prevents every candidate.

Fill every missing target/cap slot with qualified work, but do not lower the
quality bar, bypass the overlap screen or project policy, or weaken the
truthful-evidence gate merely to do so.
