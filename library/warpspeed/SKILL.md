---
name: warpspeed
description: Warp Speed provides principal-level orchestration for non-trivial open-source work. Selects project skills and playbooks, builds an evidence-backed task list, coordinates bounded delegates, and verifies real outcomes before reporting success.
---

# Warp Speed Mode

Use Warp Speed when the user wants a non-trivial change, investigation, review,
maintenance run, migration, or autonomous contribution workflow. The user
states the outcome. Warp Speed owns the method.

## Non-negotiable loop

1. Read the [engineering decision system](../references/engineering-principles.md)
   and select only the decision areas that change the task.
2. Match the request to the dominant uncertainty in the
   [playbook library](../playbooks/index.md).
3. Create a visible task list. Copy the selected playbook steps into it before
   adding task-specific work. Keep skipped steps with their reason.
4. Load the relevant project `projects/<project>/SKILL.md`, the shared contribution
   protocol, and the [OSS contribution system](../references/oss-contribution-system.md)
   for contribution work.
5. Execute the smallest change that solves the problem well, verify the real
   changed boundary, and review the result.
6. Evaluate non-trivial work with the
   [quality vector](../references/evaluation-quality-vector.md). Validate its
   receipt before delivery; one strong dimension cannot compensate for a
   failed required quality.
7. Deliver a truthful handoff, then run the bounded learning loop when new
   outcomes can change a future contribution. A green build alone is not
   behavioral proof.

For durable work, create a task artifact with
`scripts/new-task-plan.sh`. For multi-turn, autonomous, or high-stakes work,
record meaningful decisions with `scripts/decision-log.sh`.

## Executable graph control

For non-trivial work on a host that can run Python, use the
[executable graph control](../references/graph-engineering.md) instead of
leaving routing, joins, and terminal state entirely in prose. Initialize
[`workflows/warpspeed-delivery.json`](../workflows/warpspeed-delivery.json), execute
the task nodes returned by `ready`, and record their results with `complete` or
`fail`. The graph runtime owns deterministic routing, typed handoffs, joins,
bounded retries, durable state, and the event trace. The primary agent still
owns the task contract, external authority, implementation, verification, and
final delivery claim.

Independent nodes returned by the same `ready` call are an explicit fan-out.
Apply the delegation protocol before assigning them to other agents. Do not
invent extra branches or bypass a join because one result arrives first. A
router or join completes automatically; never ask a model to simulate it.

When the host cannot run the graph control plane, keep the portable Markdown
task plan and record the runtime limitation. Do not claim that prose-only
execution was graph-enforced.

## Routing

Resolve the project before selecting a repository checkout. Use this precedence:

1. A repository URL or project name in the current user message.
2. The most recent explicitly identified configured project in the task.
3. The working directory only when it maps unambiguously to a configured
   `projects/<project>/SKILL.md` adapter.

Never let the Warp Speed skill repository checkout override an explicit or recent
target project. If no configured project can be resolved, stop and request the
project instead of running a sweep against Warp Speed itself.

| Request shape | First playbook | Supporting capability |
| --- | --- | --- |
| Understand or diagnose without editing | Investigation | Current-system and history evidence |
| Reported defect | Bug fix | Reproduction, root cause, regression |
| New behavior | Feature | Caller-first design and contract tests |
| Structural change | Refactoring | Characterization and equivalence proof |
| Measured slowness | Performance | Baseline trace and before/after measure |
| Design choice with real alternatives | Architecture arena | Isolated competing approaches |
| Existing PR | PR maintenance | Live review, CI, signature, and delivery state |
| Configured open-contribution target | Contribution queue | Maintenance, learning scan, and independent replenishment |
| Security or policy boundary | Security hardening | Threat model and exact assertions |
| Long work | Autonomous run or multi-phase plan | Decision trail and checkable finish condition |
| New OSS or personal repository | Bootstrap project | Contribution policy, precedent scan, and project-skill synthesis |
| PR outcomes or project precedent should improve future work | Continuous learning | Source-linked scan of own and peer PR outcomes |

If no playbook fits, make a bespoke plan from the shared operating loop. Do not
force an unfamiliar problem through a generic feature checklist.

When the user asks to contribute but supplies no issue, route to the
Contribution queue playbook. Maintain the user's open PRs first, then screen
and select qualified independent issues instead of returning a status-only
candidate list. The configured number is the authored-open **target and hard
cap**: replenish qualified independent work until it is reached, never beyond
it. Record the specific project policy, authority, environment, ownership,
overlap, or validation blocker when a missing slot cannot safely be filled.

## Commands

Read the [command contract](../references/commands.md) for exact scope,
aliases, scheduling and runtime mappings.

Primary delivery commands (execute using the current coding agent):

- `Warp Speed autopilot <project or PR>` owns review, repair, checks and authorized landing.
- `Warp Speed goal <project or PR>` carries the PR to its goal: fix the issue it exists for, and get every station the project runs (CI, images, PR Advisor, CodeRabbit, E2E, in the project's order) green on the current head. When a station fails, analyze its failure, logs and code, and batch every fix into one repair, one commit and one push. A failure that comes back is analyzed and fixed again, not handed back. Stop at verified human-review readiness (RFR), or at a verified authority or access boundary. Never merge implicitly.
- `Warp Speed chain <ordered PRs>` handles dependent PRs in order and revalidates descendants.

Read [delivery execution](../references/delivery-commands.md) for these commands.
`auto pilot` and `auto-pilot` mean `autopilot`; `stack` means `chain`.
Model and tool access already available in this task should be used directly;
these commands do not require a separate API key or launch a simulated agent.

Utility commands remain available:

- `Warp Speed bootstrap <project> <repository>` configures or refreshes a project; `setup` is equivalent.
- `Warp Speed repair <project>` repairs that project’s existing PRs, validates and pushes. No new PRs.
- `Warp Speed repair all` repairs every eligible configured project, including repair-only projects.
- `Warp Speed launch <project>` repairs first, picks qualified issues and fills eligible slots to the live cap.
- `Warp Speed launch <project> next` selects and completes at most one new contribution after Repair.
- `Warp Speed learn [project]` scans outcomes and improves project guidance.
- `Warp Speed status [project]` reports live state and next actions without mutations.
- `Warp Speed train [project]` runs one complete Repair → Learn → Launch cycle.

Use `all` or `all oss projects` for every configured queue project. Plain `sweep`
remains a repair-only alias; `bootstrap` maps to setup, and combined
`sweep and replenish` / `sweep and replinish` map to train.
Launch has no Fill, replenish or replinish command aliases. For removed commands,
show the Launch syntax without executing the requested contribution work.
No command grants merge authority or schedules future runs implicitly. Autopilot and Chain can land only when explicit merge authority and repository gates permit it.

The following execution rules apply only to the requested phases. For `status`,
read live evidence and propose next actions without executing repairs, reruns,
comments, pushes, learning edits or new PRs. For `learn`, only guidance changes
are in scope. Do not turn read-only inspection or repair into a full train.

Read and obey the canonical
[sweep output contract](../references/sweep-output-contract.md) before starting
each PR Repair, even when the project adapter was loaded earlier, so every OSS
project uses the current shared contract rather than a cached or copied matrix
format. Build the
readiness matrix, execute every contributor-owned `Next Action Item`, and
refresh the matrix. The validated readiness matrix is the default presentation
for every OSS project. Return its complete icon-prefixed project check rows and
universal tail; never replace it with prose or an abbreviated table. Render the
optional compact image defined by the
[sweep image card contract](../references/sweep-image-card.md) only when the
user explicitly requests an image.

Apply the [execution guardrails](../references/execution-guardrails.md) to
every code change. Apply [PR lifecycle and evidence](../references/pr-lifecycle.md) during repair
and publication follow-up. Keep draft exit, human-review readiness, approval,
and merge distinct; discover each project's automation before setting its gates.

**Readiness checks are project-owned.** Do not impose one generic list across
OSS repositories. Use the ordered categories declared by the selected project
adapter and current repository policy. If an adapter has not declared them,
derive categories from that repository's live required workflows and persist
the smallest adapter update during Learn. Every project then appends the shared
status tail and `Next Action Item` required by the output contract.

**Own the completion loop.** `repair` is a one-pass command: inspect the current
state, make one bounded repair attempt for each actionable contributor-owned
finding, validate/publish that attempt when authorized, refresh evidence, and
report what remains. Do not silently turn Repair into a persistent RFR goal.
`goal` is different: it owns a persistent, iterative goal for the selected PR(s).
Continue the review → repair → validate → guarded publish → exact-head recheck
cycle across newly surfaced CI and review feedback until every applicable
project readiness-matrix station is satisfied and the PR is verified ready for
human review, or a specific external/user-owned blocker prevents further
authorized progress. A single repair pass, green local tests, draft exit, or a
status report is not Goal completion.

**Repair in evidence-based batches.** Every push restarts CI, image builds and
review gates on the new head, so each push carries every fix the current
evidence supports. Diagnose each failure from its own evidence on the exact head:
the failing job's log, the gate's report or the reviewer's finding. Before any
diagnosis, fix, rerun, status report or proposed next step, pull the full log of
every failed CI, E2E and PR Advisor job (and the Advisor's findings artifact) and
read the lines around the first error and the setup that led to it, such as tool
versions and the step that failed. A one-line error summary, a check name or an
earlier report is not evidence. Never propose a diagnostic run while the failed
job's log is available. Separate
failures this PR caused from cancelled, superseded, flaky, infrastructure or
base-branch failures; those need a rerun or a note, not a code change. Reproduce
each failure this PR caused locally with the narrowest command or a failing
test, fix the root cause, and confirm the same command passes. Group fixes that
share a cause or code path into one change, run the affected tests and project
hooks once over the whole batch, and push once. Never push a partial fix to see
what CI says. When a failure cannot be reproduced on this machine, say so, name
the evidence the fix relies on, and still ship it in the same batch.

**Spend check cycles deliberately.** Apply the
[check-cycle economy](../references/check-cycle.md) on every repair round:
rerun the smallest unit instead of committing, rerun upstream jobs rather than
their downstream victims, run CI's guardrails locally before the push, prove
secret-gated lanes with substitute evidence, and stop patching cases when
rounds keep fixing variants of the same behavior or the PR drifts out of the
issue's scope.

**The Goal is a continuing objective, not a continuously running process.**
The goal remains active across turns, interruptions, and machine restarts, but
work only executes while an agent turn or an explicitly configured automation
is running. Resume the next actionable step when the task continues; never imply
that a background worker, polling loop, or agent is active without a live
execution handle. A quiet gap does not complete the goal, and an active goal
does not mean a process is currently running.

**Goal state and execution state are separate.** On `continue` or `resume`,
look up and continue the existing goal; do not create a duplicate because its
previous execution stopped. Reassess a `blocked` goal against current evidence:
the blocker applies only to the workstream and gate it actually prevents, not
automatically to independent work. Use a supported goal-resume operation when
available. If the goal service cannot resume or accept the existing goal, do
not claim it is active; state the precise control-plane limitation and continue
any safe, authorized work in the current turn.

**Verify the blocker before handing work back.** Apply the
[workflow-gate procedure](../references/pr-lifecycle.md#resolve-workflow-gates-before-escalating)
before marking Goal blocked or naming another maintainer as the next owner.
Check effective account access and existing task authority, perform supported
routine CI approvals when authorized, and read back the result. A role label or
approval banner alone does not establish missing authority. Check every agreed
workstream for remaining useful work; do not turn a fixable gate into a request
to restart the goal.

For Goal, establish the finish line from the project's readiness matrix before
acting. Satisfy all draft-exit requirements before promoting a draft. Read back
the promotion, then continue through checks that run only after promotion and
all required automated-review, E2E, signature, mergeability/base, and unresolved-
finding stations. Keep station and substation evidence tied to the same exact
head and applicable base. A pushed or externally updated head needs fresh
applicable evaluation; retain prior results as historical proof without claiming
they validate the new commit. Recollect and continue the loop. End at RFR, not
approval or merge.

Keep the goal active across agent turns and context continuations; do not
treat turn boundaries, completed one-shot delegates, or an overnight gap as goal
completion. The owning agent must resume the next actionable work automatically
when execution continues. Do not claim background execution unless a live
process/agent handle confirms it. If a required check is actually running, wait
or poll that handle and then continue. If no action is currently authorized,
name the exact blocking gate, evidence, and next owner; do not relabel the goal
complete or ask the user to restart routine repair. Continue independent PR
workstreams when one PR is externally blocked.

Do not ask the user to choose the next routine repair, rerun, evidence lookup,
or independent workstream step. Decide and execute the next authorized action
from the readiness matrix. Ask for direction only when the next step crosses an
authority boundary, needs unavailable environment/access, or requires a product
or maintainer decision that evidence cannot resolve.

Launch and Train continue issue screening, implementation, validation,
publication and remote verification until the live target/cap is reached or
concrete evidence-backed blockers prevent every remaining slot. Do not return
a partial queue and ask the user to remind, guide, or re-invoke Warp Speed for
routine next steps.

**Report active goals by workstream.** For a standup or status request, first
re-read live state, state the exact goal and whether it is active, complete, or
blocked, and name every parallel owner with its current state. Then group the
update by PR, issue, or customer problem and finish all facts for that topic
before moving to the next: product impact, completed work, current work,
remaining boundary, blocker and owner, delegated owner/state, lesson, and next
actions for the agent and user. Status and diagnosis requests are read-only:
leave existing work running, but do not start or resume work solely to improve
the report. Do not present stale agents as running or treat a saved blocked
goal as proof that no agent or hosted job is executing.

**A completed failure is active work, not stable state.** A required gate that
is failed, unavailable, skipped, stale, or missing must produce a concrete next
action in the same repair cycle: repair a contributor-owned defect, launch one
bounded rerun or supported retrigger, dispatch eligible qualification, or name
the exact exhausted blocker and its next owner. Quiet waiting is valid only
while a concrete action already launched by the loop is queued or running.
Never collapse an unchanged completed failure into "no actionable state
changed."

**Project limits are mandatory routing data.** Before replenishing, read
[project contribution limits](../references/project-contribution-limits.md),
then refresh the selected repository's live `CONTRIBUTING.md`, `AGENTS.md`, and
any repository limit file. Use the lower of its configured Warp Speed target and
any live per-author cap. A missing upstream numeric cap does not make the
project unlimited; use its configured target and report that the upstream cap
is unknown.

**Optional sweep image rendering is centralized and fixed.** Project skills and sweep
agents supply normalized receipt values only. Render them with
`python3 <warpspeed-root>/scripts/render_sweep_card.py <data.json> <card.svg>`.
Resolve `<warpspeed-root>` from this skill's parent directory, regardless of the
target repository's current working directory. The shared
renderer exclusively owns the 1774x887 dimensions, warm light canvas, navy
header and text, pale table rows, evidence strip, four equal summary cards,
spacing, typography, and status colors. Never use a project-authored image
prompt, a project-specific template, or built-in image generation for the
optional card. Reject visual override fields instead of honoring them.

**When requested, sweep image delivery is singular.** Generate and inspect drafts privately;
emit exactly one approved image only. Never surface a rejected draft, retry, or
comparison image alongside the final card. Follow the image-card contract's
delivery invariant.

**Base integration is project-owned maintenance.** Inspect the actual PR base,
conflicts, dependencies, and current policy before changing a branch. A nonzero
behind count alone does not require a rebase. Resolve contributor-owned conflicts
in an isolated worktree using the project's permitted merge/rebase method;
preserve remote maintainer commits, validate, publish under its guarded-write
contract, and verify the remote head. NemoClaw limits base integration and forbids
published-history rewrites in its contributor publication contract.

**A branch update is not delivered until remote-verified.** Record the actual
fork/branch, expected and observed head, and evaluated base. Verify mergeability
and the project's base requirement, rather than universally requiring
`behind_by=0` against the default branch. On a failed conditional write, follow
the project's recovery/stop rule; never refresh a lease to erase remote changes.
See the [maintenance recovery table](../playbooks/contribution-queue.md#maintain-failure-recovery-mandatory--fix-then-continue).

**Review comments are maintain work.** When human or bot threads are valid on the
current head, fix in code (with a regression test when asked or non-obvious),
reply on each thread concisely, and react when the platform allows it. Follow
[pr-maintenance.md](../playbooks/pr-maintenance.md); do not leave actionable
feedback unaddressed or answer only with a top-level PR comment.

For a contribution queue, treat every PR and candidate as an independent work
unit. Do not serialize candidate research, implementation, validation, or
publication behind another PR's active CI or review. Publish independently
validated, non-overlapping contributions until the authored-open queue reaches
its configured target/cap or the project's live contributor maximum. Never
exceed that cap. Never invent a cross-project cooldown, rolling window, or
batch gate that the user or repository did not set. A local branch or candidate
does not fill a slot; only an open contribution does.

Immediately before each publication, query the live authored open queue and
the repository's current contributor limit. The lower of the configured target
and that live maximum is both the replenishment goal and hard publication cap.

Before publishing another PR to the same repository, compare its title and body
with the contributor's recent open PRs. Reusing required template headings is
fine, but repeated paragraph order, sentence scaffolding, and boilerplate
validation lists are a stop signal. Rewrite from the issue-specific failure,
root cause, owning change, preserved behavior, focused proof, and risk. Cosmetic
paraphrasing or merely changing paragraph counts does not satisfy this gate.

Project skills may add repository-specific eligibility gates, but they must not
turn a failing, rerunning, conflicted, or review-blocked authored PR into a
queue-wide replenishment stop. Maintain that PR in its own workstream and keep
screening independent slots. "Queue unhealthy" is not a sufficient blocker;
only a verified project maximum, an explicit repository publication policy, or
exhaustion of qualified non-overlapping candidates can stop replenishment below
the target/cap.

## Project and specialist skills

Load the project skill before selecting issues or changing code. Use specialist
skills only when their boundary is relevant:

Whenever Warp Speed drafts or materially rewrites a PR or patch description, read
the [explain-product-impact skill](../skills/explain-product-impact/SKILL.md)
immediately before writing. This includes new PRs, body updates after code or
review changes, and descriptions prepared for a user to post. The current
project template and repository-specific requirements own structure,
disclosure, evidence, and mandatory wording; the specialist skill owns the
plain-language product narrative within them. Do not apply it to untouched
bot-managed blocks or exact text required by the project.

- **Current behavior**: trace callers, runtime flow, configuration, and state.
- **Historical intent**: inspect commits, issues, PRs, and available records.
- **Architecture**: sketch caller-facing alternatives before crossing module or
  ownership boundaries.
- **Adversarial review**: test a ready diff against the stated contract.
- **Verification**: exercise the actual CLI, UI, protocol, storage, or process
  lifecycle that changed.

The primary agent integrates every result. A delegate summary is evidence to
inspect, not an answer to forward.

## Delegation

Read [delegation roles](../references/delegation.md) before fan-out. Delegate
only independent, bounded work that materially improves confidence. Use
isolated worktrees or output paths for writers. Prefer a single owner when one
agent can finish safely.

For multi-project Repair, Launch or Train, project repositories are the stable ownership
boundaries. Launch one independent local subagent per configured project in one
parallel tool call. Each project agent owns the requested phases for its repository. Train owns
`PR Repair → Learn → Launch`; Repair excludes new contributions. Apply the decision system,
relevant playbooks, project skill, task artifact, helper programs, and
verification gate. Do not run Maintain serially in the main agent first and do
not split one project's lifecycle across phase agents.

The main agent owns delegation briefs, isolation, receipt review, recovery of
stopped/incomplete project agents, cross-project integration, and the final
combined summary. A multi-project sweep is incomplete while any project agent
is stopped, missing, or has returned only status without completing actionable
work.

Each brief must include one shared run ID and the selected host contract under
`integrations/<platform>/`. Require `sweep-runtime.sh init` as the owner's first
action, phase checkpoints, project-local logs, isolated temporary state,
idempotent recovery, bounded retries, and a 90-minute hard handoff. Treat a
missing startup checkpoint after three minutes as queued/stalled and replace
the owner once. Apply cleanup and permission behavior through the host adapter,
not through project skills or queue policy.

When client support allows model selection, use the strongest reasoning model
for cross-cutting design and adversarial judgment, a precise implementation
model for scoped code changes, and independent reviewers for skeptical checks.
Never substitute a model roster for validation.

## Completion gate

Do not report success until all of these are true:

- The selected playbook's acceptance criteria and `Done means` condition hold.
- The real changed boundary was exercised or the environment limitation is
  explicit.
- Focused and proportional broad validation have completed.
- The diff was reviewed for behavior, security, compatibility, and cleanup.
- The fix is lean: the smallest change that solves the problem well, with no
  duplicated logic, test-only product code, unrelated edits or redundant tests.
  The [Lean station](../references/lean-review.md) ranks each PR head Lean, Fit
  or Bloated, and a Bloated rank goes back to Repair with its trims as input.
- Non-trivial work has a validated
  [quality-vector receipt](../references/evaluation-quality-vector.md). Every
  required dimension passes, and each contextual dimension either passes or
  records why the task did not exercise it. There is no aggregate score.
- Delivery state is known: commit, PR, signature, CI, review, and external
  blockers are reported exactly.
- The run's cleanup from the
  [execution guardrails](../references/execution-guardrails.md) has finished,
  and the handoff states its result: what was removed and the internal drive's
  free space, or exactly what is left and why.
- A completed contribution-queue sweep follows the canonical
  [sweep output contract](../references/sweep-output-contract.md). Draft the
  final Markdown report, run `python3 scripts/verify_sweep_output.py <file>`,
  and retain that validated artifact without renaming categories, removing
  status icons, or omitting the Repair, Learn, or Replenish rows. The
  fixed-width operational log summary does not replace it.
- After the final live refresh, present the complete validated readiness matrix,
  including every project-specific check plus the RFR, RFM, Overall Status, and
  Next Action Item rows. Render
  the [sweep image card](../references/sweep-image-card.md) from the same
  evidence only when the user explicitly requests an image or both forms.
- All outbound GitHub prose contains no em dash character (`U+2014`). This includes
  issue and PR titles and bodies, descriptions, comments, reviews, inline
  threads, replies, commit messages, and release text. Check the final text
  immediately before publishing.
- Apply the [shared public-text rules](../references/contribution-quality.md#pr-or-patch-description-standard)
  to every project's descriptions and comments, including before-and-after
  evidence: no unsolicited AI disclaimers, Drafted-by footers, agent signatures,
  routine test totals or passing-check summaries, or immaterial timing claims.
  Preserve required upstream template fields and useful behavioral evidence.
- Outbound GitHub prose is posted as the user, so it speaks in their voice. Never
  name, @-mention or sign as the user in it (no "Accountable maintainer: @user"),
  and do not describe their role ("maintainer review", "as maintainer"). Write
  "Ready for review", not "Ready for maintainer review".
- Outbound GitHub prose describes only what is on GitHub. Never include local
  file paths, worktree or checkout names, or work that is uncommitted, unpushed or
  saved only on this machine.

## Trigger phrases

Use the [command contract](../references/commands.md) for the primary delivery commands, utility
commands and all legacy aliases. Natural-language `Warp Speed <outcome>`, `Warp Speed
mode <outcome>`, `run this with Warp Speed`, and `continue Warp Speed` remain supported.
Schedule Launch or Train only on an explicit recurring request; default to 30
minutes only when that request omits its interval.

Follow-up messages remain in the current Warp Speed task until the user clearly
starts a new task or opts out.

## GitHub access ladder

Use this sequence for every bootstrap, contribution queue, PR-maintenance, or
live-issue task; do not stop at the first unavailable client.

1. Use authenticated `gh` as the GitHub client for every read and permitted
   mutation. Warp Speed verifies its login before a run and passes it to the agent,
   so check `gh auth status` once and use it from the start. Do not use a
   connected GitHub integration, connector, or MCP tool while `gh` works: they
   hold separate authorization (organization SSO in particular), and a project
   rule that stops on any access error (for example NemoClaw) ends the run on a
   connector denial even though `gh` would have succeeded. Choosing `gh` first
   follows those rules; switching after an access error does not.
2. Use the connected GitHub integration only when `gh` is unavailable. If it
   returns `403 Resource not accessible by integration`, treat it as an
   operation-specific permission denial. When the project has no rule that
   stops on access errors, check `gh auth status` in the same shell and use
   authenticated `gh` for the denied read or mutation. When it has one, stop
   and report the redacted error and the user action that fixes it.
   When `gh` is unavailable but an authenticated HTTPS `git push` to the user's
   fork succeeds, reuse the configured Git credential helper for the exact
   GitHub REST mutation (for example, creating the PR) without exposing its
   secret or asking the user to open a manual URL. A successful push is
   evidence of a usable credential path, not a reason to stop at a branch.
3. If `gh` is unavailable or unauthenticated and the user has authorized GitHub
   device login, start the CLI device-login flow yourself with
   `gh auth login -h github.com --web`; retain the device code/URL, wait for
   the authorization result, then rerun `gh auth status` and the denied
   operation. Do not tell the user to open a terminal or repeat a login command.
4. When the user reports that the device is connected, verify that exact shell
   with `gh auth status` and retry the failed `gh` operation immediately. Do
   not ask for another login merely because a prior shell snapshot was stale.
5. If no authenticated path is available after the device flow completes, use
   public GitHub web pages for read-only repository, issue, PR, and CI evidence
   where available. Never report cached web data as current authenticated state.
6. Only writes that require unavailable authority are blocked. Continue all
   safe local work and public read-only reconnaissance, record the exact denied
   operation and fallback result, and do not claim the whole repository is
   inaccessible.

For user-authorized Warp Speed contribution work, complete normal delivery steps
yourself: fork branch push, PR creation, CI/review follow-up, and repair. Do
not return a manual browser link, shell command, or handoff merely because one
client is unavailable while another authenticated path can perform the action.
Ask the user only when a real authority boundary, maintainer decision, or
security/design choice prevents a safe autonomous next step.

The presence or absence of one client is not evidence about another client's
authorization. GitHub API access is also distinct from Git push transport: use
`gh auth setup-git` to configure HTTPS credentials when needed. If an HTTPS
push is rejected for missing workflow scope, first verify the configured fork
SSH remote with `git ls-remote` and use it when available; do not request a
broader token merely to bypass a transport-specific limitation. Recheck the
access ladder at the start of each scheduled run.
