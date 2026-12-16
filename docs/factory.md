# The factory file

The factory file says how Warp Speed runs a project's PRs: how many rounds a Goal
gets, which model and effort each kind of round uses, where agents run, how
runs are scored and priced, and what self-improvement and benchmarks do.

- `factory/default.json` holds the shared settings.
- `factory/<project id>.json` overrides any of them for one project, for
  example `factory/nvidia--nemoclaw.json`.

Objects merge key by key, and any other value replaces the one below it. Every
key is checked. A file that does not parse, or that has an unknown key or a bad
value, is left out and its error is shown in Settings on the Performance page, so Warp Speed keeps
running on the last good layer. Changes are read on the next use; no restart is
needed.

```json
{
 "version": 1,
 "rounds": {"max": 12, "perDay": 40},
 "prices": {"*": {"input": 1.25, "cachedInput": 0.125, "output": 10}},
 "routing": {"default": {"effort": "xhigh"}, "conflict": {"effort": "high"}},
 "compute": {"priority": "low", "maxAgents": 2, "remote": null},
 "scorers": {"rules": ["minor-bot-round", "cost-heavy"], "judge": {"enabled": false}},
 "improve": {"afterLand": true, "weekly": false, "prune": false, "autoApply": true, "hourly": true},
 "benchmark": {"configs": [{"name": "high", "effort": "high"}]}
}
```

## Keys

| Key | Meaning |
| --- | --- |
| `version` | Always `1`. |
| `rounds.max` | Most repair rounds one Goal run may take, 1 to 50. One agent takes the rounds in turn. |
| `rounds.perDay` | Most repair rounds one PR may use in a day, 1 to 200. Rounds that only rerun jobs or dispatch E2E do not count. |
| `prices.<model>` | US dollars per million `input`, `cachedInput` and `output` tokens. `*` applies to any model without its own entry. |
| `routing.<kind>` | `model` and `effort` for one kind of round. Kinds are `conflict`, `ci`, `review`, `e2e`, `local` and `default`; a kind's route sits on top of `default`. A model applies to Codex rounds only. |
| `compute.priority` | `normal`, `low` or `background`. Low and background run agents at a lower CPU priority so the laptop stays usable. |
| `compute.maxAgents` | Legacy field, 1 to 16. Settings → Agents → Worker pool sets the active worker limit. Each worker runs its own builds and checks. |
| `compute.remote` | `null`, or `{"host": "...", "root": "...", "enabled": true}` to run Goal rounds over SSH on another machine. `host` is an SSH host name and `root` is a folder on that machine. |
| `scorers.rules` | Which free rule scorers run over stored runs. |
| `scorers.judge` | An optional model judge, off by default: `enabled`, `sample` (share of runs, 0 to 1), `maxRuns` judged in a week and `effort`. The judge rides on a Self-improve run, so it adds one answer, not a run. |
| `improve.afterLand` | After a Warp Speed PR merges or closes, analyze it and feed findings to the automatic queue. |
| `improve.hourly` | Scan local factory activity hourly and investigate recurring problems with GPT-6.3 Astra. This global setting is independent of project lessons. |
| `improve.autoApply` | Feed shared lessons into the hourly check and apply project skills and checks in separate batches. |
| `improve.weekly` | Legacy default for weekly adapter pruning when `improve.prune` is unset. |
| `improve.prune` | Once a week, measure the project adapter against its `checks.json` and the last month of runs, and shrink the sections a check already enforces or that almost no run used. It only removes or shortens guidance. Defaults to `improve.weekly`. |
| `lane.own` | Repositories the signed-in account owns or maintains. With `auto` on (the default; a project file can set it to false), every ten minutes Warp Speed starts one triage or launch there when an agent slot is free beyond the one it keeps for repairs, until `rfrPerDay` PRs reached ready for review today (default 20) or `open` PRs are open (default 10). Launches open draft PRs. |
| `lane.upstream` | Every other repository. With `auto` on (the default), it launches the same way but, with `quickOnly` (the default), only issues triage marked as quick wins, ready in one or two rounds. It keeps the project's contribution limit as its open PR cap, stops at `rfrPerDay` (default 5) and triages at most every six hours. Owners or `owner/repo` names explicitly listed in `exclude` are excluded from automatic triage and launch. The default exclusion list is empty; workers must still check and follow the repository’s current contribution and AI policies. |
| `benchmark.configs` | Model and effort pairs that a benchmark replays stored rounds with. Each needs a `name`. |
| `done.rubric` | The definition of done: 1 to 20 criteria a Goal's PR must meet before the Goal may stop as ready for review. A separate read-only agent grades the PR head against them using the checks, threads, description and diff Warp Speed fetches. A miss goes back to the working agent as the next round, with the grader's evidence. |
| `memory.use` | Project memory, on by default: every run's prompt starts with the facts earlier runs recorded about the project, newest first and at most about 6,000 characters, as hints to check. A run may add up to five durable facts in a fenced `warpspeed-memory` block; facts that look like credentials are dropped. The facts are listed on the Performance page, where any can be forgotten. |
| `memory.weekly` | Once a week, from eight facts, a read-only run merges duplicate facts, drops stale ones and proposes guidance for facts that came back on three runs or more. Memory changes only from its fenced answer; a failed pass is tried again a day later. Proposals wait on the Performance page and are applied with Self-apply. |
| `budget.run` | Spending limit for one run: `usd` (estimated at `prices`), `tokens` (as the agent reports them), or both. Usage is counted when each agent turn ends, for Codex and Cursor alike, and the turn that crosses the limit is stopped. A Goal stops with "Stopped at the spending limit". |
| `budget.day` | The same limits for everything run on the project since midnight. Once reached, Warp Speed starts no more runs on the project that day and running Goals stop before their next round. |
| `secrets.real` | Off by default: a testing run gets a placeholder for each inference key, and Warp Speed's local proxy puts the real key back only on requests to `integrate.api.nvidia.com` and `inference-api.nvidia.com`. Set it to `true` for a project whose tests need the key itself, such as a tool that calls NVIDIA from its own container; the key's value is then scrubbed from the run's output, log and report. |
| `done.tries` | Failed grades a Goal may have, 1 to 5, default 3. After the last one the Goal stops with "the definition of done is not met" instead of ready for review. |

## Scorers

| Scorer | Flags a run that |
| --- | --- |
| `minor-bot-round` | started a round on CodeRabbit activity alone |
| `rerun-repeat` | reran what an earlier round already reran on the same commit |
| `silent-wait` | had two hours or more between rounds with nothing in between |
| `outside-claim` | ended by blaming something outside the PR for a job an earlier round found failing only on this PR |
| `ceremony` | started a round on approval or preview checks that no code change can pass |
| `round-cap` | ran out of rounds |
| `cost-heavy` | cost at least $15 and at least three times the median run |

## Scheduled runs

The Performance page can start a status refresh, an issue triage or a repair of
the project's open PRs every day, every week, or every 1 to 168 hours, at this
machine's local time. A scheduled run goes through the same checks as one you
start yourself: the agent limit, the spending limit and paused contributions.
When every agent is busy, the schedule tries again five minutes later. A time
missed while Warp Speed was off runs once when it is back. A repair pushes only
when the schedule says so. Each schedule keeps its last 20 starts and can be
paused, run now or deleted.

## Remote compute

A remote round pushes the worktree's commit and uncommitted changes to the
remote machine, runs the agent there, and brings its commits and changes back.
The remote machine needs `git`, `rsync`, the agent CLI and the agent's own
sign-in. Use **Check** on the Performance page before you enable it.

## Self-improvement and benchmarks

With `improve.hourly` enabled in `factory/default.json`, Warp Speed checks
the last hour of local activity for timeouts, repeat repairs, unpublished
work and delays reaching review or maintainer approval. It starts at most
one GPT-6.3 Astra investigation per hour, only when there is evidence.
The worker can fix up to three confirmed factory problems in a signed
local commit. RSI has one dedicated worker in addition to the regular pool.
Hourly checks, project fixes and PR analyses take turns on it. A full pool
of 13 regular agents still allows one RSI worker. Other work cannot borrow it.
Disk, quota, project and clean checkout checks still apply. Evidence stays
queued for up to a day, with at most three attempts per signal in that time.
See the latest scan and results under Self-improvement in All projects.

With `improve.autoApply` enabled, engine and shared skill findings compete
with live signals for the same three hourly platform slots. Project skills
and mechanical checks rotate separately, up to three per eligible project per
pass. Each project batch needs a tracked merged or closed PR as evidence.
The hourly scan still runs when automatic PR learning is disabled.
Set `improve.autoApply` to `false` in a project's factory file to pause that
project's skills and checks. One writer makes tested, signed local commits.
It never pushes or repairs the source PR.

RSI shows five problems by default. A new occurrence after a verified fix
reopens the problem. Within each layer, repeated reports from the same PR
count once. Ranking favors recurrences, then distinct sources and estimated
minutes saved per PR. The storage sweep keeps raw findings for seven days
and compact summaries and PR links for 28 days. Verified commit and file
records survive the cleanup.

Unfinished checkout edits and resource limits defer work without consuming it.
An applied result requires the host to verify the new signed commit, its place
in Warp Speed's history, and the reported changed files. Unsupported or already
covered proposals are recorded separately from applied fixes.

A benchmark replays a stored round from its starting commit in a scratch
checkout, then compares the result with what was actually merged. The score is
0.4 × the file overlap plus 0.6 × the added-line overlap. Each replay is a real
agent run, so it costs tokens.
