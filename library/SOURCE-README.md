# Starfighter

Starfighter is an AI graph engineering system for accountable software delivery.
Its canonical workflow is an executable 23-node, 53-edge DAG that controls
routing, evidence fan-out, typed joins and handoffs, bounded retries, repair,
review, and terminal delivery or blocked states.

Describe the outcome. Starfighter investigates the repository, selects the owning
boundary, executes the appropriate playbook, verifies changed behavior at a
real edge, and keeps open pull requests merge-ready. The graph records what ran,
what was learned, why the work moved forward, and whether delivery actually
completed.

Portable `projects/<slug>/SKILL.md` files preserve each repository's live
conventions, validation commands, review handling, and submission practices.
Starfighter can therefore resume or hand off work without reconstructing the project
contract in every session.

Starfighter covers investigation, bug fixes, features, refactors, performance work,
security hardening, pull request maintenance, repository bootstrap, and long
autonomous runs across public, private, and internal repositories.

## Software delivery, controlled as a graph

Most agent workflows leave engineering control flow inside a conversation.
Investigation, implementation, validation, repair, and delivery may all occur,
but nothing outside the model reliably enforces their order, inputs, retries, or
completion conditions.

Starfighter makes that control flow executable. Agents and humans still own the
reasoning and work inside task nodes; the workflow graph owns readiness,
parallel branches, joins, routing, recovery, and terminal state. Structured
outputs are validated before they become downstream inputs, failed verification
enters a bounded repair loop, and success is not available until the delivery
contract is satisfied.

Playbooks, decision rules, project skills, task artifacts, and verification
gates supply the engineering method executed by that graph. Together they
produce a traceable contribution with visible decisions and proof at the
changed boundary, not merely a plausible patch.

```mermaid
%%{init: {'theme':'neutral'}}%%
flowchart LR
  A["Outcome and constraints"] --> B["Frame request"]
  B --> C{"Mode router"}
  C --> D["Evidence fan-out"]
  D --> E(("Settled join"))
  E --> F["Plan and bounded work"]
  F --> G["Real-boundary verification"]
  G --> H{"Verification router"}
  H -->|pass| I["Review"]
  H -->|recoverable| J["Repair and reverify"]
  H -->|blocked| K["Blocked receipt"]
  J --> I
  I --> L["Quality-vector evaluation"]
  L --> N{"Quality router"}
  N -->|ready| O["Live delivery refresh"]
  N -->|blocked| K
  O --> M["Delivery receipt"]
```

The standard is simple: write less code, own the right boundary, and prove what
changed.

## Graph engineering, enforced

Starfighter separates three concerns that are often blurred together:

- The **agent harness** supplies models, tools, permissions, memory, and task
  execution.
- The **reasoning loop** investigates, designs, implements, verifies, and
  reviews the change.
- The **workflow graph** deterministically controls readiness, fan-out, joins,
  routing, retries, terminal state, and the event trail.

The canonical [delivery workflow](workflows/starfighter-delivery.json) is data, not
a diagram that the model is expected to remember. Its 25 nodes and 58 edges
cover investigation, change, maintenance, and replenishment. Task nodes remain
owned by the coding-agent host or a human; the standard-library
[graph runtime](scripts/starfighter-graph.py) owns the control flow around them.

That turns the major handoffs into executable contracts:

- routers select explicit success, recovery, and blocked paths, with a required
  default edge;
- joins wait for all required inputs, including settled joins after conditional
  branches;
- JSON Schema validates workflow input, task output, and downstream handoffs
  before state changes;
- retries are bounded, and exhausted attempts follow declared error edges;
- `run.json` persists atomic, resumable state plus an ordered event trace;
- a validated quality vector gates delivery without averaging independent
  qualities into one score;
- a typed delivery refresh re-reads volatile external state after the last
  mutation, so an earlier queue count or branch comparison cannot certify the
  final receipt;
- Mermaid diagrams are generated from the same graph that executes.

```bash
python3 scripts/starfighter-graph.py validate workflows/starfighter-delivery.json
python3 scripts/starfighter-graph.py diagram workflows/starfighter-delivery.json
python3 scripts/starfighter-graph.py init workflows/starfighter-delivery.json \
  .starfighter/runs/example --run-id example \
  --input-json '{"outcome":"Fix duplicate OAuth sessions","preserve":["valid login and logout"]}'
python3 scripts/starfighter-graph.py ready .starfighter/runs/example
python3 scripts/verify_quality_vector.py .starfighter/tasks/example-quality.json
```

The host claims a ready task with `start`, then reports a typed result through
`complete` or a bounded attempt failure through `fail`. Another process or
session can resume from the same run directory. Version 1 rejects cycles and
uses explicit finite repair paths so joins and resumption remain unambiguous.
See [Executable Graph Control](references/graph-engineering.md) for the full
node, edge, state, and host contract.

Before delivery, Starfighter evaluates correctness, scope discipline, evidence,
policy compliance, collision avoidance, delivery completeness, recovery,
learning, privacy, and reporting truthfulness. Required dimensions must pass;
contextual dimensions must pass when exercised or state why they do not apply.
No passing dimension can compensate for a failure in another. See the
[evaluation quality vector](references/evaluation-quality-vector.md) for the
receipt schema and promotion rules.

Starfighter follows how a strong engineer joins a codebase: read docs and history,
understand open and closed merge requests, contribute, learn from outcomes, and
keep improving. That learning is evidence-backed: bootstrap a new repository
from its sources, ship real changes, then run a calibrated
[continuous learning](references/continuous-learning.md) loop instead of
rewriting instructions from noise.

The method is in production across major open-source projects (tables below).
The same mechanism applies to private repos and internal monorepos; public OSS
is where the review history is easiest to bootstrap against.

## starfighter-Assisted Contributions

These contributions were assisted by Starfighter.

| Project | Contributions | Open | Merged | Merged % |
|--------------|---------------|------|--------|----------|
| <a href="https://github.com/apache/airflow"><img src="https://apache.org/logos/res/airflow/default.png" alt="Apache Airflow logo" height="18"></a> <a href="https://github.com/apache/airflow">Apache Airflow</a> | [33](https://github.com/apache/airflow/pulls/{{you.github}}) | 5 | 11 | 33.3% |
| <a href="https://github.com/apache/hadoop"><img src="https://apache.org/logos/res/hadoop/hadoop.png" alt="Apache Hadoop logo" height="18"></a> <a href="https://github.com/apache/hadoop">Apache Hadoop</a> | [15](https://github.com/apache/hadoop/pulls/{{you.github}}) | 8 | 4 | 26.7% |
| <a href="https://github.com/apache/spark"><img src="https://apache.org/logos/res/spark/spark.png" alt="Apache Spark logo" height="18"></a> <a href="https://github.com/apache/spark">Apache Spark</a> | [4](https://github.com/apache/spark/pulls/{{you.github}}) | 2 | 0 | 0.0% |
| <a href="https://github.com/apache/superset"><img src="https://apache.org/logos/res/superset/default.png" alt="Apache Superset logo" height="18"></a> <a href="https://github.com/apache/superset">Apache Superset</a> | [2](https://github.com/apache/superset/pulls/{{you.github}}) | 2 | 0 | 0.0% |
| <a href="https://github.com/openclaw/clawhub"><img src="https://raw.githubusercontent.com/openclaw/clawhub/main/public/og-logo.png" alt="ClawHub logo" height="18"></a> <a href="https://github.com/openclaw/clawhub">ClawHub</a> | [21](https://github.com/openclaw/clawhub/pulls/{{you.github}}) | 0 | 9 | 42.9% |
| <a href="https://github.com/NousResearch/hermes-agent"><img src="https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/static/img/logo.png" alt="Hermes Agent logo" height="18"></a> <a href="https://github.com/NousResearch/hermes-agent">Hermes Agent</a> | [11](https://github.com/NousResearch/hermes-agent/pulls/{{you.github}}) | 9 | 0 | 0.0% |
| <a href="https://github.com/UKGovernmentBEIS/inspect_ai"><img src="https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_ai/main/docs/images/aisi-logo.svg" alt="AISI logo" height="18"></a> <a href="https://github.com/UKGovernmentBEIS/inspect_ai">Inspect AI</a> | [32](https://github.com/UKGovernmentBEIS/inspect_ai/pulls/{{you.github}}) | 1 | 17 | 53.1% |
| <a href="https://github.com/meridianlabs-ai/inspect_petri"><img src="https://raw.githubusercontent.com/meridianlabs-ai/inspect_petri/main/docs/images/petri.svg" alt="Inspect Petri logo" height="18"></a> <a href="https://github.com/meridianlabs-ai/inspect_petri">Inspect Petri</a> | [3](https://github.com/meridianlabs-ai/inspect_petri/pulls/{{you.github}}) | 0 | 1 | 33.3% |
| <a href="https://github.com/Leaflet/Leaflet"><img src="https://avatars.githubusercontent.com/u/2854298?v=4" alt="Leaflet logo" height="18"></a> <a href="https://github.com/Leaflet/Leaflet">Leaflet</a> | [5](https://github.com/Leaflet/Leaflet/pulls/{{you.github}}) | 5 | 0 | 0.0% |
| <a href="https://github.com/NVIDIA/Megatron-LM"><img src="https://avatars.githubusercontent.com/u/1728152?v=4" alt="NVIDIA logo" height="18"></a> <a href="https://github.com/NVIDIA/Megatron-LM">Megatron-LM</a> | [5](https://github.com/NVIDIA/Megatron-LM/pulls/{{you.github}}) | 5 | 0 | 0.0% |
| <a href="https://github.com/openclaw/openclaw"><img src="https://raw.githubusercontent.com/openclaw/openclaw/main/ui/public/favicon.svg" alt="OpenClaw logo" height="18"></a> <a href="https://github.com/openclaw/openclaw">OpenClaw</a> | [30](https://github.com/openclaw/openclaw/pulls/{{you.github}}) | 1 | 4 | 13.3% |
| <a href="https://github.com/NVIDIA/OpenShell"><img src="https://raw.githubusercontent.com/NVIDIA/OpenShell/main/docs/brand/assets/favicon.svg" alt="OpenShell logo" height="18"></a> <a href="https://github.com/NVIDIA/OpenShell">OpenShell</a> | [1](https://github.com/NVIDIA/OpenShell/pulls/{{you.github}}) | 0 | 0 | 0.0% |
| <a href="https://github.com/pytorch/pytorch"><img src="https://raw.githubusercontent.com/pytorch/pytorch/main/docs/source/_static/img/pytorch-logo-flame.svg" alt="PyTorch logo" height="18"></a> <a href="https://github.com/pytorch/pytorch">PyTorch</a> | [23](https://github.com/pytorch/pytorch/pulls/{{you.github}}) | 12 | 6 | 26.1% |
| <a href="https://github.com/NVIDIA/SkillSpector"><img src="https://avatars.githubusercontent.com/u/1728152?v=4" alt="NVIDIA logo" height="18"></a> <a href="https://github.com/NVIDIA/SkillSpector">SkillSpector</a> | [10](https://github.com/NVIDIA/SkillSpector/pulls/{{you.github}}) | 5 | 5 | 50.0% |
| <a href="https://www.schedmd.com/"><img src="https://raw.githubusercontent.com/SchedMD/slurm/master/doc/html/slurm_logo.png" alt="Slurm logo" height="18"></a> <a href="https://www.schedmd.com/">Slurm</a> | [3](https://support.schedmd.com/buglist.cgi?email3={{you.github}}%40gmail.com&emaillongdesc3=1&emailtype3=substring&list_id=418332&product=Slurm&query_format=advanced&resolution=---) | 3 | 0 | 0.0% |
| <a href="https://github.com/meridianlabs-ai/ts-mono"><img src="https://avatars.githubusercontent.com/u/196480008?v=4" alt="Meridian Labs logo" height="18"></a> <a href="https://github.com/meridianlabs-ai/ts-mono">ts-mono</a> | [8](https://github.com/meridianlabs-ai/ts-mono/pulls/{{you.github}}) | 2 | 6 | 75.0% |
| **Total Contributions** | **206** | **60** | **63** | **30.6%** |

**Total Contributions:** 206 · **Success Rate:** 30.6% merged (63 of 206)

## Non-starfighter Contributions

These contributions were not assisted by Starfighter.

| Project | Contributions | Open | Merged | Merged % |
|--------------|---------------|------|--------|----------|
| <a href="https://github.com/apache/avro"><img src="https://apache.org/logos/res/avro/default.png" alt="Apache Avro logo" height="18"></a> <a href="https://github.com/apache/avro">Apache Avro</a> | [1](https://issues.apache.org/jira/browse/AVRO-1419) | 1 | 0 | 0.0% |
| <a href="https://github.com/apache/druid"><img src="https://apache.org/logos/res/druid/default.png" alt="Apache Druid logo" height="18"></a> <a href="https://github.com/apache/druid">Apache Druid</a> | [1](https://github.com/apache/druid/pulls/{{you.github}}) | 0 | 1 | 100.0% |
| <a href="https://github.com/eBay/nvidiagpubeat"><img src="https://avatars.githubusercontent.com/u/3639281?v=4" alt="eBay Open Source logo" height="18"></a> <a href="https://github.com/eBay/nvidiagpubeat">nvidiagpubeat</a> | Creator and maintainer | N/A | N/A | N/A |
| <a href="https://github.com/apache/pig"><img src="https://apache.org/logos/res/pig/default.png" alt="Apache Pig logo" height="18"></a> <a href="https://github.com/apache/pig">Apache Pig</a> | [2](https://issues.apache.org/jira/issues/?jql=key%20in%20(PIG-1885%2C%20PIG-671)) | 0 | 2 | 100.0% |
| <a href="https://github.com/apache/zeppelin"><img src="https://zeppelin.apache.org/assets/themes/zeppelin/img/zepLogo.png" alt="Apache Zeppelin logo" height="18"></a> <a href="https://github.com/apache/zeppelin">Apache Zeppelin</a> | [6](https://github.com/apache/zeppelin/pulls/{{you.github}}) | 0 | 0 | 0.0% |
| <a href="https://github.com/NICTA/scoobi"><img src="https://avatars.githubusercontent.com/u/1151968?v=4" alt="Scoobi logo" height="18"></a> <a href="https://github.com/NICTA/scoobi">Scoobi</a> | [2](https://github.com/NICTA/scoobi/pulls/{{you.github}}) | 0 | 0 | 0.0% |
| **Total Contributions** | **12** | **1** | **3** | **25.0%** |

Refresh counts with [projects/oss-contribution-readme/SKILL.md](projects/oss-contribution-readme/SKILL.md).

## Two ways to start

Starfighter applies to **any non-trivial engineering work** on any repository you can
read (public Git, private Git, internal monorepos). The playbooks cover
investigation, bug fixes, features, refactors, performance, security, and long
autonomous runs, not only external contribution.

| Entry | When to use it |
| --- | --- |
| **[Focused task](#use-starfighter-for-a-focused-task)** | You know the outcome: fix a bug, add behavior, investigate a system. |
| **[Onboard to a repository](#onboard-to-a-repository)** | Starfighter does not know this codebase yet, or you want to maintain a queue of in-flight changes and keep learning. |

The [project skills](#project-skills) table lists repositories that already have
adapters. Many are public OSS projects because their code and review history are
easy to bootstrap against; your own repositories use the same mechanism.

## Use Starfighter for a focused task

When you already know the issue, task, or outcome, give Starfighter the concrete
request and preserved behavior:

```text
Starfighter The OAuth callback occasionally creates duplicate sessions.
Reproduce both deliveries, trace the owning race, fix it, and prove one session
is created. Keep valid login and logout behavior unchanged.
```

Starfighter matches the request to a playbook, loads the project skill when one
exists, builds a task plan, and holds the work to the completion gate.

## Onboard to a repository

Use this path when a new engineer would: clone, read, learn from merge-request
history, contribute, and maintain ongoing work.

The six chat commands are defined in the [command contract](references/commands.md):

| Command | What it does |
| --- | --- |
| `Starfighter setup <project> <repo URL>` | Configure or refresh a project's contribution guidance. |
| `Starfighter repair <project>` | Fix existing PRs, validate and push. No new PRs. |
| `Starfighter launch <project>` | Repair first, then fill eligible slots to the live cap. |
| `Starfighter learn <project>` | Improve guidance from PR reviews and outcomes. |
| `Starfighter status <project>` | Read-only queue, CI, review and blocker report. |
| `Starfighter train <project>` | One complete Repair → Learn → Launch cycle. |

Use `all` or `all oss projects` to target every configured queue project:

```text
Starfighter setup pytorch https://github.com/pytorch/pytorch
Starfighter repair all
Starfighter launch switchyard
Starfighter learn switchyard
Starfighter status all
Starfighter train all oss projects
```

Setup reads policy, architecture, tooling and representative PR history before
writing an evidence-backed adapter. See the [setup playbook](playbooks/bootstrap-project.md).
Repair fixes contributor-owned issues on existing PRs. Launch adds qualified,
independent contributions up to the lower of the configured target/cap and live
contributor maximum. Train also runs the bounded learning scan before filling.
Status proposes next actions without executing them. None grants merge authority.

Repair, Launch, Train and Status return the complete project-specific readiness
matrices defined by the [output contract](references/sweep-output-contract.md).
Receipt phase names remain `Repair`, `Learn`, `Replenish` for compatibility;
Replenish records Launch. Unrequested phases are explicitly marked. Request the
optional compact image explicitly when useful.

For multi-project execution, independent owners handle isolated project
boundaries and the coordinator verifies every receipt before the combined
handoff. Each owner executes only the requested phases. Runtime checkpoints
and host behavior remain under [`integrations/`](integrations/).

Legacy names continue to work: `bootstrap` → `setup`, plain `sweep` → `repair`,
and `sweep and replenish` / `sweep and replinish` → `train`.
Launch has no legacy Fill or replenishment command aliases.

### Scheduling

Each command runs once. To request recurring operation explicitly:

```text
Schedule Starfighter train all oss projects every hour
```

If a scheduling request for Launch or Train omits the interval, use 30 minutes.
A plain `Starfighter train all` does not create an automation. The
[continuation pack](automations/continuation/README.md) supplies the portable
full-cycle prompt; existing helper filenames and saved runtime schemas remain
compatible. Project limits and publication authority still apply.

## Getting started (agent setup)

Add or attach [starfighter Mode](starfighter/SKILL.md) to your coding agent, then attach
the relevant project skill under `projects/`. Natural-language examples above
are messages for the agent. For non-trivial work on a Python-capable host,
Starfighter Mode uses the executable graph control plane and the agent executes the
task nodes returned by `ready`. Hosts that cannot run it use the Markdown task
plan and completion gate as a documented portable fallback.

## What makes it an engineering system

| Layer | Purpose |
| --- | --- |
| [starfighter Mode](starfighter/SKILL.md) | Routes the request, keeps the plan visible, selects supporting capabilities, and enforces the completion gate |
| [Executable graph](references/graph-engineering.md) | Enforces typed handoffs, deterministic routers, joins, bounded retries, resumable state, and an inspectable event trail |
| [Evaluation quality vector](references/evaluation-quality-vector.md) | Evaluates ten independently evidenced qualities and blocks delivery when a required or exercised dimension is incomplete |
| [Engineering decision system](references/engineering-principles.md) | Guides ownership, complexity, reliability, security, evidence, and delivery decisions without reducing engineering to a count of slogans |
| [Playbook library](playbooks/index.md) | Supplies the ordered work moves for investigation, change, assurance, autonomous work, and contribution queues |
| [Project skills](#project-skills) | Supply each repository's policy, commands, layout, CI, review, and local conventions |
| [Parallel-work protocol](references/delegation.md) | Defines accountable integration, isolated writers, independent review, and evidence handoffs |
| [Task artifacts and helpers](#durable-work) | Make decisions, completion criteria, and verification replayable across agents and sessions |
| [Contribution tracker](#starfighter-assisted-contributions) | Verified cross-project PR counts and merge rates |

The system is intentionally layered. A project skill does not have to recreate
general engineering judgment, and Starfighter does not claim to know local facts it
has not read from the project.

The decision system is grounded in a short, explicit
[engineering foundations reading map](references/engineering-foundations.md),
then translated into work moves rather than copied as book summaries.

## Repository map

```text
starfighter/
├── starfighter/        Router and specialist role definitions
├── workflows/    Executable, validated workflow specifications
├── references/   Shared protocols, principles, graph, and evidence rules
├── playbooks/    Work sequences selected by uncertainty and risk
├── projects/     One project-specific skill per repository
├── scripts/      Graph runtime, task artifacts, and validation helpers
├── tests/        Graph control-plane behavior and recovery tests
├── automations/  Optional continuation prompts for supported clients
└── README.md      Start here (includes contribution matrix)
```

The top-level folders are intentional: shared engineering guidance is separate
from project adapters, and reusable playbooks are separate from both.

## The five engineering areas and 32 principles

These are the decision areas every non-trivial task can draw from. Starfighter names
only the principles that change a real choice in the task plan. There are **32
actionable principles** across the five areas below. The five areas organize the
principles; they do not replace them.

| Area | Principles used when needed |
| --- | --- |
| **Frame the problem** | [explicit contracts](references/engineering-principles.md#make-the-contract-explicit); [evidence ladder](references/engineering-principles.md#treat-evidence-as-a-ladder); [caller and user context](references/engineering-principles.md#start-from-the-user-and-caller); [facts versus inference](references/engineering-principles.md#distinguish-facts-inferences-and-decisions); [uncertainty](references/engineering-principles.md#name-uncertainty); [observable finish lines](references/engineering-principles.md#set-an-observable-finish-line) |
| **Design the right change** | [owning boundary](references/engineering-principles.md#change-the-smallest-owning-boundary); [singular authority](references/engineering-principles.md#make-authority-singular); [complexity reduction](references/engineering-principles.md#reduce-complexity-before-adding-it); [understandable interfaces](references/engineering-principles.md#prefer-deep-understandable-boundaries); [compatibility](references/engineering-principles.md#preserve-compatibility-deliberately); [idempotence](references/engineering-principles.md#make-retries-converge); [failure design](references/engineering-principles.md#design-failure-as-behavior); [reversible units](references/engineering-principles.md#use-reversible-units) |
| **Build for operation** | [lifecycle ownership](references/engineering-principles.md#treat-time-and-lifecycle-as-data); [testable security properties](references/engineering-principles.md#make-security-properties-concrete); [real integration contracts](references/engineering-principles.md#validate-real-integration-contracts); [built-in quality](references/engineering-principles.md#build-quality-into-the-path); [useful observability](references/engineering-principles.md#make-observability-useful); [performance budgets](references/engineering-principles.md#budget-performance-and-resource-behavior) |
| **Verify and learn** | [reproduction](references/engineering-principles.md#reproduce-before-theorizing); [changed-boundary proof](references/engineering-principles.md#prove-the-changed-boundary); [valid and rejection paths](references/engineering-principles.md#verify-both-acceptance-and-rejection); [diff review](references/engineering-principles.md#review-the-diff-as-a-product); [replayable receipts](references/engineering-principles.md#leave-a-replayable-receipt); [durable lessons](references/engineering-principles.md#turn-lessons-into-leverage) |
| **Collaborate without losing ownership** | [one integrator](references/engineering-principles.md#keep-one-accountable-integrator); [stable partitions](references/engineering-principles.md#partition-by-stable-boundaries); [isolated writers](references/engineering-principles.md#isolate-writers); [bounded cognitive load](references/engineering-principles.md#minimize-cognitive-load); [skeptical independence](references/engineering-principles.md#use-skeptical-independence); [complete delivery state](references/engineering-principles.md#finish-the-delivery-loop) |

Read the complete, actionable wording in the
[engineering decision system](references/engineering-principles.md).

## How work comes together

Starfighter turns a requested outcome into evidence-backed delivery on any
repository. Shared engineering practice joins project-specific skills; it does
not apply one generic prompt everywhere.

```mermaid
%%{init: {'theme':'neutral'}}%%
flowchart TD
  A["Issue or requested outcome"] --> B["Starfighter: select work mode"]
  B --> C["Project skill: live policy and commands"]
  B --> D["Decision system: ownership and risk"]
  B --> E["Playbook: ordered moves"]
  C --> F["Task plan: evidence and done means"]
  D --> F
  E --> F
  F --> G["Implement at owning boundary"]
  G --> H["Focused plus real-boundary proof"]
  H --> I["Review, CI, merge request, receipt"]
  I --> J["Learning log and optional tracker"]
```

In practice:

1. Starfighter turns the request into a checkable finish condition, constraints, and
   a playbook.
2. The project skill supplies current repo facts: policy, overlap checks where
   relevant, file layout, test commands, signing or review rules, and live CI
   expectations.
3. The decision system changes the actual engineering choices: where to fix the
   behavior, what must remain compatible, which boundary needs realistic proof,
   and how to make failure and security properties explicit.
4. The playbook makes the work sequence visible. It prevents an agent from
   dropping reproduction, validation, or review just because a patch looks
   plausible.
5. Delivery ends with an evidence receipt. For external contribution portfolios,
   the [OSS contribution system](references/oss-contribution-system.md) and
   [contribution tracker](#starfighter-assisted-contributions) record portfolio state without
   replacing the source repository's authoritative merge request.

## Learning over time

After meaningful outcomes such as your reviews, CI results, merged or closed merge
requests, and peer work on the same codebase, run the
[continuous learning](playbooks/continuous-learning.md) scan. Starfighter adopts
only **durable**, source-linked rules (policy, recurring patterns, verified
repairs) into the project skill or learning log. It does not rewrite its
instructions from noise, single failures, or unexplained closures. That keeps
the system improving the way a team culture improves: calibrated, reviewable,
and tied to real evidence.

## Start multiple agents without making a mess

Starfighter can use several agents, but only where parallel work is genuinely
independent. It does not treat “more agents” as a quality guarantee.

```mermaid
%%{init: {'theme':'neutral'}}%%
flowchart LR
  L["Lead: contract, risk, and merge owner"] --> I["Investigator: facts"]
  L --> A["Architect: bounded alternatives"]
  L --> W["Writer: isolated worktree"]
  W --> V["Verifier: actual boundary"]
  I --> M["Lead checks evidence"]
  A --> M
  V --> M
  M --> R["Single reviewed integration"]
```

Before fan-out, the lead gives every delegate one bounded question or write
scope, an isolated worktree or output path, expected deliverable, and stop
condition. Investigators and reviewers return evidence. Only the integrator
owns the final diff and delivery claim. This creates enough verification for
parallel work to improve confidence without turning the repository into a
shared mutable scratchpad.

When client support allows model selection, use the strongest available
reasoning model for cross-cutting design and skeptical review, and a precise
implementation model for a scoped edit. The proof still comes from the contract,
tests, real-boundary execution, and final review, not from a model label.

## Durable work

Use the helper programs when a task spans multiple turns, agents, or days.

```bash
./scripts/new-task-plan.sh oauth-session-race 'Stop duplicate OAuth sessions' 'bug fix'
./scripts/check-task-plan.sh .starfighter/tasks/oauth-session-race.md
./scripts/decision-log.sh .starfighter/decisions/oauth-session-race.tsv reproduce \
  'Two callback deliveries create two records' reproduced
python3 scripts/starfighter-graph.py status .starfighter/runs/oauth-session-race --full
python3 scripts/starfighter-graph.py events .starfighter/runs/oauth-session-race
./scripts/verify-skill-layout.sh
```

The task plan holds the outcome, constraints, completion condition, selected
playbook moves, and evidence. The decision log makes autonomous work reviewable
instead of mysterious.

## Project skills

These are existing project adapters containing repository-specific facts Starfighter has
already bootstrapped or scaffolded. New repositories begin with bootstrap in
[Onboard to a repository](#onboard-to-a-repository). Public OSS entries below
are examples with visible history; private and internal repositories use the
same layout under `projects/<slug>/`.

| Project | Skill |
| --- | --- |
| <a href="https://github.com/NVIDIA-AI-Blueprints/aiq"><img src="https://avatars.githubusercontent.com/u/1728152?v=4" alt="NVIDIA logo" height="18"></a> <a href="https://github.com/NVIDIA-AI-Blueprints/aiq">NVIDIA AIQ</a> | [projects/aiq/SKILL.md](projects/aiq/SKILL.md) |
| <a href="https://github.com/apache/airflow"><img src="https://apache.org/logos/res/airflow/default.png" alt="Apache Airflow logo" height="18"></a> <a href="https://github.com/apache/airflow">Apache Airflow</a> | [projects/apache/airflow/SKILL.md](projects/apache/airflow/SKILL.md) |
| <a href="https://github.com/apache/hadoop"><img src="https://apache.org/logos/res/hadoop/hadoop.png" alt="Apache Hadoop logo" height="18"></a> <a href="https://github.com/apache/hadoop">Apache Hadoop</a> | [projects/apache/hadoop/SKILL.md](projects/apache/hadoop/SKILL.md) |
| <a href="https://github.com/apache/spark"><img src="https://apache.org/logos/res/spark/spark.png" alt="Apache Spark logo" height="18"></a> <a href="https://github.com/apache/spark">Apache Spark</a> | [projects/apache/spark/SKILL.md](projects/apache/spark/SKILL.md) |
| <a href="https://github.com/apache/superset"><img src="https://superset.apache.org/img/superset-logo-horiz-apache.svg" alt="Apache Superset logo" height="18"></a> <a href="https://github.com/apache/superset">Apache Superset</a> | [projects/apache/superset/SKILL.md](projects/apache/superset/SKILL.md) |
| <a href="https://github.com/openclaw/clawhub"><img src="https://raw.githubusercontent.com/openclaw/clawhub/main/public/og-logo.png" alt="ClawHub logo" height="18"></a> <a href="https://github.com/openclaw/clawhub">ClawHub</a> | [projects/clawhub/SKILL.md](projects/clawhub/SKILL.md) |
| <a href="https://github.com/NousResearch/hermes-agent"><img src="https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/static/img/logo.png" alt="Hermes Agent logo" height="18"></a> <a href="https://github.com/NousResearch/hermes-agent">Hermes Agent</a> | [projects/hermes-agent/SKILL.md](projects/hermes-agent/SKILL.md) |
| <a href="https://github.com/UKGovernmentBEIS/inspect_evals">Inspect Evals</a> | [projects/inspect-evals/SKILL.md](projects/inspect-evals/SKILL.md) |
| <a href="https://github.com/UKGovernmentBEIS/inspect_ai"><img src="https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_ai/main/docs/images/aisi-logo.svg" alt="AISI logo" height="18"></a> <a href="https://github.com/UKGovernmentBEIS/inspect_ai">Inspect AI</a> | [projects/inspect-ai/SKILL.md](projects/inspect-ai/SKILL.md) |
| <a href="https://github.com/meridianlabs-ai/inspect_petri"><img src="https://raw.githubusercontent.com/meridianlabs-ai/inspect_petri/main/docs/images/petri.svg" alt="Inspect Petri logo" height="18"></a> <a href="https://github.com/meridianlabs-ai/inspect_petri">Inspect Petri</a> | [projects/inspect-petri/SKILL.md](projects/inspect-petri/SKILL.md) |
| <a href="https://github.com/openclaw/openclaw"><img src="https://raw.githubusercontent.com/openclaw/openclaw/main/ui/public/favicon.svg" alt="OpenClaw logo" height="18"></a> <a href="https://github.com/openclaw/openclaw">OpenClaw</a> | [projects/openclaw/SKILL.md](projects/openclaw/SKILL.md) |
| <a href="https://github.com/pytorch/pytorch"><img src="https://raw.githubusercontent.com/pytorch/pytorch/main/docs/source/_static/img/pytorch-logo-flame.svg" alt="PyTorch logo" height="18"></a> <a href="https://github.com/pytorch/pytorch">PyTorch</a> | [projects/pytorch/SKILL.md](projects/pytorch/SKILL.md) |
| <a href="https://www.schedmd.com/"><img src="https://raw.githubusercontent.com/SchedMD/slurm/master/doc/html/slurm_logo.png" alt="Slurm logo" height="18"></a> <a href="https://www.schedmd.com/">Slurm</a> | [projects/slurm/SKILL.md](projects/slurm/SKILL.md) |
| <a href="https://github.com/NVIDIA/SkillEvaluator"><img src="https://avatars.githubusercontent.com/u/1728152?v=4" alt="NVIDIA logo" height="18"></a> <a href="https://github.com/NVIDIA/SkillEvaluator">SkillEvaluator</a> | [projects/skillevaluator/SKILL.md](projects/skillevaluator/SKILL.md) |
| Contribution matrix | [README § Contributions](#starfighter-assisted-contributions) · [projects/oss-contribution-readme/SKILL.md](projects/oss-contribution-readme/SKILL.md) |

## Works across coding agents

Starfighter uses portable `SKILL.md` files and Markdown artifacts. It can guide
Codex, Claude Code, Cursor, Gemini CLI, Aider, Continue, OpenCode, Cline, and
other agents that load local instructions.

Clients differ in their scheduler, worktree, browser, and delegation support.
Starfighter uses those capabilities when present. Its Python control plane is
host-neutral and calls back into the client only for executable task nodes.
When Python execution is unavailable, Starfighter falls back to a portable core:
explicit contracts, bounded work, durable Markdown artifacts, and evidence.
That fallback must not be described as runtime-enforced graph execution.

## What Starfighter does not promise

Starfighter cannot make a model correct by declaration. It cannot bypass repository
permissions, replace maintainer or reviewer judgment, or turn missing test
infrastructure into a green result. Bootstrap and learning stay evidence-backed
and refreshable. The graph controls work; it does not execute task bodies or
grant authority the host does not have. Starfighter exposes those limits and creates
the smallest durable verification capability when the project needs one.

## Install

```bash
git clone https://github.com/deepujain/starfighter.git
cd Starfighter
./scripts/verify-skill-layout.sh
```

The canonical repository is [deepujain/starfighter](https://github.com/deepujain/starfighter).
The public skill is `starfighter/SKILL.md`, and local runtime state lives under
`.starfighter/`.

The verification script checks the skill layout, validates the canonical graph,
and runs the control-plane, sweep-card, and quality-vector tests. Validate an
individual evaluation receipt with
`python3 scripts/verify_quality_vector.py <receipt.json>`.

Attach [starfighter Mode](starfighter/SKILL.md) and the target project skill when one
exists. For merge-request queue work on external repositories, also attach
[contribution quality](references/contribution-quality.md).

Apache License 2.0. See [LICENSE](../LICENSE).
