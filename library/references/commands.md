# Starfighter commands

These are chat instructions for the coding agent, not shell executables. This
reference owns public command meanings; project adapters add policy and checks,
not different meanings for the same command.

| Command | Scope and completion |
| --- | --- |
| `Starfighter autopilot <project or PR URL>` | Own the review → repair → re-review cycle in the current task, validate the latest head, push authorized repairs and follow checks. Land only with explicit merge authority and satisfied repository gates; otherwise report the exact external blocker. No implicit Launch. |
| `Starfighter goal <project or PR URL>` | Own a persistent RFR objective for the selected PR(s), not a continuously running process: on each active turn, iterate review → repair → validate → authorized guarded publish → exact-head recheck through every applicable readiness-matrix station, including post-promotion checks, until verified human-review readiness or a concrete blocker with evidence and owner. Resume the next action when execution continues; claim background activity only with a live process handle. Do not auto-merge. |
| `Starfighter chain <ordered PR URLs or declared chain>` | Resolve and verify parent dependencies, then apply the review/repair loop to each PR in dependency order. Revalidate descendants after parent changes or merges. No unrelated contribution filling. |
| `Starfighter bootstrap <project> <repository URL>` / `Starfighter setup <project> <repository URL>` | Configure or refresh the project adapter from repository policy, architecture, toolchain and PR history. Does not start contributions. A URL alone may supply the project name. |
| `Starfighter repair <project>` | Make one bounded repair pass over every authored open PR: inspect current gates/findings, attempt actionable contributor-owned fixes, validate and publish when authorized, then report refreshed exact-head state and remaining actions. No new PRs and no promise to continue iterating to RFR. |
| `Starfighter repair all` | Enumerate all eligible configured projects, repair their authored open PRs, validate, push and verify. Include repair-only projects; exclude paused/untracked projects. No new PRs. |
| `Starfighter launch <project> next` | Repair existing PRs first, select the next eligible unclaimed issue, implement and validate it, then publish one contribution within authorization and the live cap. Stop after one new PR or a concrete blocker. |
| `Starfighter launch [project]` | Repair existing PRs first, then publish qualified independent contributions until the live target/cap is reached or concrete blockers exhaust eligible slots. Capture lessons encountered in the work. |
| `Starfighter learn [project]` | Run a bounded own/peer PR outcome scan and improve the narrowest guidance supported by evidence. Does not repair PRs or publish new contributions. |
| `Starfighter status [project]` | Read live queue, CI, review, branch and blocker state and report next actions. Read-only for repositories and external services: no repairs, pushes, comments, reruns, skill edits or new PRs. Local report artifacts are allowed. |
| `Starfighter train [project]` | Run one complete PR Train cycle: Repair → Learn → Launch. Includes the bounded learning scan before filling eligible slots. Stops at the cap or evidence-backed blockers. Does not merge PRs or create a schedule. |

Use a project name for one repository, or `all` / `all oss projects` for all
configured OSS queue projects. Enumerate that scope before execution. An omitted
project uses explicit active task context; never substitute the Starfighter checkout
for the user's target. If context does not resolve the scope, ask for the target.
Existing user pauses and repository publication rules apply to every command.
A command does not grant merge authority or bypass exact-content approval gates.

## Bootstrap, Repair and Launch execution

- `Starfighter bootstrap <project> <repository URL>` reuses or creates one canonical
  adapter and registry entry from live upstream guidance. Refresh discovery and
  verify project skills are visible. Do not duplicate an existing adapter or
  start a contribution during bootstrap. `bootstrap <repository URL>` may infer
  the project name; `setup` remains equivalent.
- `Starfighter repair <project>` handles every authored open PR in that project.
  `Starfighter repair for <project>` and `Starfighter repair for all` mean the same scopes
  as `repair <project>` and `repair all`. Read live reviews, latest CI attempts,
  conflicts and publication rules; review → repair → validate → re-review, push
  authorized fixes and verify the remote head. Record external blockers per PR
  and continue other eligible PRs. Never turn Repair into issue discovery/Launch.
- `Starfighter launch <project>` actively picks the next qualified issue after Repair,
  rather than asking the user to supply one. Screen ownership, linked PRs,
  duplicate work, maintainer discussion, reproducibility, scope and validation.
  Implement, review, test, publish within authorization, and verify the result.
  Recount authored open PRs before each publication. Continue to the configured
  cap unless the user requested only the next issue or another explicit count.
  `Starfighter launch <project> next` or “launch <project>, pick the next issue” limits
  the run to one new contribution; it still requires a free eligible slot.
  If every candidate is blocked, give evidence rather than inventing work.
- A request only to suggest/select an issue is read-only discovery, not authority
  to publish. A request to update these command definitions does not execute them.

Accept the obvious `pusalr` typo as `starfighter` when followed by a supported command.
Use canonical spelling in output. Existing Autopilot, Goal and Chain meanings
remain unchanged; do not confuse a contribution queue with dependent PRs.

## Agent execution

Autopilot, Goal and Chain are the primary delivery commands. Accept `auto pilot`
and `auto-pilot` as aliases for `autopilot`, and `stack` as an alias for `chain`.
Read [delivery command execution](delivery-commands.md) when one is invoked.
Execute the requested workflow with the current coding agent's available tools;
do not respond with only a plan, simulation, or a request for an API key when
working repository tools and model access are already available.

These are skill instructions interpreted by the current agent. They do not
install a shell executable, connect the web UI to a chat session, or establish
an unattended process. Report missing repository/tool access precisely. Never
claim the model alone supplies filesystem, GitHub, scheduling or merge access.
The utility commands below retain their meanings: `repair`, `launch`, `learn`,
`status`, `setup`, and `train` remain supported, not silently remapped to modes
with different scope. `chain` means dependent PRs, not Repair → Learn → Launch.

## Untracked projects

NemoClaw contribution work resumed by explicit user request on 2026-09-29.
Use its current registry target and recheck live repository limits and publication
gates. Dropping an individual contribution does not pause the whole project.
Other paused or untracked projects remain excluded from contribution work;
dashboard visibility and read-only tracking alone do not resume them.

## Cold vault: repair only

ts-mono is in the cold vault by user decision (2026-09-25). OpenClaw left it
on 2026-11-17 and takes new contributions again.
Include ts-mono's existing active PRs in `repair all` and explicit project Repair.
Exclude it from `train all`, `launch all`, and their aliases. An
explicit project Train or Launch request does not lift this restriction; only
an explicit user decision to re-enable new contributions does.

Do not discover new issues, replenish slots, create new or replacement PRs,
or publish parked candidates for ts-mono. Repair concrete CI, review,
or conflict defects on existing PRs, record external blockers, then stop.
Report active PR counts and repair state, not missing Launch slots. Once no
active PRs remain, no contribution work remains. Do not close existing PRs
without instruction. This restriction does not include ClawHub.

## Removed commands

`Starfighter fill`, `Starfighter replenish`, and `Starfighter replinish` are not supported.
Do not route them to Launch or execute work. State that the command was removed
and show `Starfighter launch <project>` (or `next` for one contribution) instead.
There is no backward-compatible Fill alias. Internal graph identifiers and
historical receipt field names are not accepted as chat commands.

## Command aliases

Natural-language `Starfighter <outcome>`, `Starfighter mode <outcome>`, `run this with
Starfighter`, and `continue Starfighter` invoke the same router. Recognize the following
aliases before routing and preserve their scope:

| Alias phrase, with `starfighter` or no prefix | Canonical command |
| --- | --- |
| `bootstrap` | `setup` |
| `sweep` | `repair` |
| `sweep and replenish`, `sweep and replinish` | `train` |
| `scan <project> lessons` | `learn <project>` |

Match combined phrases before plain `sweep`. In particular, `sweep all` remains
repair-only; it must not become a full train because multiple projects are named.
Use canonical names in new instructions and examples. Dated historical records
and quoted old requests retain their original wording.

## Scheduling

`launch` and `train` each run once. Schedule only when the user explicitly requests
recurrence. If they request scheduled `launch` or `train` (including aliases)
without an interval, use 30 minutes; preserve an explicit interval. A saved task's
objective controls its scope, not an old display name containing `sweep`.

## Runtime compatibility

Keep existing helper filenames, checkpoint values, receipt schemas and graph
mode identifiers stable. They are internal interfaces, not public commands:

| Public command | Existing graph mode |
| --- | --- |
| `autopilot`, `goal` | `maintain` (selected PR scope; no Launch) |
| `chain` | `maintain` per dependency, with an explicit dependency plan and parent validation gates |
| `setup` | `change` (adapter creation/refresh only) |
| `repair`, plain `sweep` | `maintain` |
| `launch` | `replenish` |
| `learn` | `change` (guidance only; plan includes the bounded outcome scan) |
| `status` | `investigate` (plan explicitly reads live PR delivery state) |
| `train`, combined sweep alias | `sweep` |

The internal graph mode `sweep` is the full train, unlike the public legacy word
`sweep`, which means repair. Select the mode from this table, never by copying
the user's verb. The frame and plan retain the requested scope through work and
delivery. Launch uses the existing replenish evidence route, so its plan must
explicitly inspect live PR heads, reviews, CI and branches and complete Repair
before candidate publication, even though that graph route has no separate
`delivery-state` evidence node. `status` must not inherit mutation steps from a project repair recipe.

Canonical readiness receipts retain `Repair`, `Learn`, `Replenish` phase rows for
compatibility; `Replenish` records the public Launch phase. Repair reports that row
as `Not requested`; Status reports all mutation phases as `Not requested
(read-only status)` and records proposed actions without executing them. Launch
records encountered lessons; Train records the full bounded learning scan.
The completion gate always applies to the requested command, not unrequested
phases. Existing scripts such as `bootstrap-project.sh`, `sweep-tick-prompt.sh`
and `verify_sweep_output.py` retain their paths.

The canonical skill is `starfighter/SKILL.md`. The canonical repository and clone URL
are `https://github.com/deepujain/starfighter` and
`https://github.com/deepujain/starfighter.git`. Runtime state lives under `.starfighter/`,
environment settings use the `STARFIGHTER_*` prefix, and graph control uses
`starfighter-graph.py` with `starfighter-delivery.json`.
