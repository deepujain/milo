# Pulsar commands

These are chat instructions for the coding agent, not shell executables. This
reference owns public command meanings; project adapters add policy and checks,
not different meanings for the same command.

| Command | Scope and completion |
| --- | --- |
| `pulsar setup <project> <repository URL>` | Configure or refresh the project adapter from repository policy, architecture, toolchain and PR history. Does not start contributions. A URL alone may supply the project name. |
| `pulsar repair [project]` | Inspect every authored open PR, fix contributor-owned CI/review/conflict issues, validate, push and verify. No new PRs. |
| `pulsar fill [project]` | Repair existing PRs first, then publish qualified independent contributions until the live target/cap is reached or concrete blockers exhaust eligible slots. Capture lessons encountered in the work. |
| `pulsar learn [project]` | Run a bounded own/peer PR outcome scan and improve the narrowest guidance supported by evidence. Does not repair PRs or publish new contributions. |
| `pulsar status [project]` | Read live queue, CI, review, branch and blocker state and report next actions. Read-only for repositories and external services: no repairs, pushes, comments, reruns, skill edits or new PRs. Local report artifacts are allowed. |
| `pulsar train [project]` | Run one complete PR Train cycle: Repair → Learn → Fill. Includes the bounded learning scan before filling eligible slots. Stops at the cap or evidence-backed blockers. Does not merge PRs or create a schedule. |

Use a project name for one repository, or `all` / `all oss projects` for all
configured OSS queue projects. Enumerate that scope before execution. An omitted
project uses explicit active task context; never substitute the Pulsar checkout
for the user's target. If context does not resolve the scope, ask for the target.
Existing user pauses and repository publication rules apply to every command.
A command does not grant merge authority or bypass exact-content approval gates.

## Untracked projects

NemoClaw is untracked by user decision (2026-09-28). Exclude it from Fill,
Repair, Train, sweep aliases, scheduled queue work and tracking summaries.
Do not inspect or repair its existing PRs, discover candidates, or publish new
PRs. Keep historical receipts and project guidance only as reference. Resume
tracking only after an explicit user instruction to re-enable it.

## Cold vault: repair only

OpenClaw and ts-mono are in the cold vault by user decision (2026-09-25).
Include their existing active PRs in `repair all` and explicit project Repair.
Exclude both projects from `train all`, `fill all`, and their aliases. An
explicit project Train or Fill request does not lift this restriction; only
an explicit user decision to re-enable new contributions does.

Do not discover new issues, replenish slots, create new or replacement PRs,
or publish parked candidates for either project. Repair concrete CI, review,
or conflict defects on existing PRs, record external blockers, then stop.
Report active PR counts and repair state, not missing Fill slots. Once no
active PRs remain, no contribution work remains. Do not close existing PRs
without instruction. This restriction does not include ClawHub.

## Command aliases

Natural-language `pulsar <outcome>`, `pulsar mode <outcome>`, `run this with
pulsar`, and `continue pulsar` invoke the same router. Recognize the following
aliases before routing and preserve their scope:

| Alias phrase, with `pulsar` or no prefix | Canonical command |
| --- | --- |
| `bootstrap` | `setup` |
| `sweep` | `repair` |
| `replenish`, `replinish` | `fill` (retain the legacy bounded learning scan) |
| `sweep and replenish`, `sweep and replinish` | `train` |
| `scan <project> lessons` | `learn <project>` |

Match combined phrases before plain `sweep`. In particular, `sweep all` remains
repair-only; it must not become a full train because multiple projects are named.
Use canonical names in new instructions and examples. Dated historical records
and quoted old requests retain their original wording.

## Scheduling

`fill` and `train` each run once. Schedule only when the user explicitly requests
recurrence. If they request scheduled `fill` or `train` (including aliases)
without an interval, use 30 minutes; preserve an explicit interval. A saved task's
objective controls its scope, not an old display name containing `sweep`.

## Runtime compatibility

Keep existing helper filenames, checkpoint values, receipt schemas and graph
mode identifiers stable. They are internal interfaces, not public commands:

| Public command | Existing graph mode |
| --- | --- |
| `setup` | `change` (adapter creation/refresh only) |
| `repair`, plain `sweep` | `maintain` |
| `fill` | `replenish` |
| `learn` | `change` (guidance only; plan includes the bounded outcome scan) |
| `status` | `investigate` (plan explicitly reads live PR delivery state) |
| `train`, combined sweep alias | `sweep` |

The internal graph mode `sweep` is the full train, unlike the public legacy word
`sweep`, which means repair. Select the mode from this table, never by copying
the user's verb. The frame and plan retain the requested scope through work and
delivery. Fill uses the existing replenish evidence route, so its plan must
explicitly inspect live PR heads, reviews, CI and branches and complete Repair
before candidate publication, even though that graph route has no separate
`delivery-state` evidence node. `status` must not inherit mutation steps from a project repair recipe.

Canonical readiness receipts retain `Repair`, `Learn`, `Replenish` phase rows for
compatibility; `Replenish` records the public Fill phase. Repair reports that row
as `Not requested`; Status reports all mutation phases as `Not requested
(read-only status)` and records proposed actions without executing them. Fill
records encountered lessons; Train records the full bounded learning scan.
The completion gate always applies to the requested command, not unrequested
phases. Existing scripts such as `bootstrap-project.sh`, `sweep-tick-prompt.sh`
and `verify_sweep_output.py` retain their paths.

The canonical skill is `pulsar/SKILL.md`. The canonical repository and clone URL
are `https://github.com/deepujain/pulsar` and
`https://github.com/deepujain/pulsar.git`. Runtime state lives under `.pulsar/`,
environment settings use the `PULSAR_*` prefix, and graph control uses
`pulsar-graph.py` with `pulsar-delivery.json`.
