# Lessons from the SkillSpector Bootstrap (2026-09-19/20)

Source: the `oss - skillspector` side chat and the main chat, 2026-09-19 21:01 PDT
through 2026-09-20. These are the mistakes the user corrected during the
SkillSpector bootstrap and the setup of the Starfighter repair+replenish cron.
Every correction below is in the user's own words, quoted.

Rule of thumb behind all of them: the skill already says everything. Read it,
run it verbatim, and stop improvising.

---

## 1. Run the skill verbatim — never paraphrase skill instructions into job bodies

**(a) What the assistant did wrong.** When the user asked for "Starfighter repair and
replenish," the assistant wrote the cron job body with its own paraphrased,
custom instructions for repair, replenish, and reporting — instead of
deferring to the Starfighter skill, which already defines all of that as one
combined `Starfighter launch <project>` command.

**(b) the user's correction** (2026-09-19 21:28 PDT):

> "Please, you need to use the repair skill to replenish skill, and the output.
> All of that is combined into one repair and replenish and everything is there
> in the skill, which is inside Starfighter. You must use that."

**(c) Durable lesson.** The schedule only names the skill, the orchestrator
contract, the project adapter, and the sweep output contract, then runs the
skill's command verbatim (e.g. `Starfighter launch skillspector`). Repair +
replenish, the output contract, the readiness matrix — all of it comes from the
skill. The only thing in the job description besides that is scheduling
bookkeeping (overlap lock, activity log entry, daily log). the user repeated the
demand when the ts-mono and airflow hourly crons were created (2026-09-19
22:53 PDT): "100% use skill instructions and no paraphrases." Same rule applies
to every Starfighter cron, present and future.

## 2. Return the complete validated readiness matrix after every run

**(a) What the assistant did wrong.** The original repair schedule carried a
one-line shortcut: "If a run finds nothing actionable, you'll get a one-liner
instead of the full matrix." That contradicted the skill's sweep output
contract, which forbids collapsing the matrix ("Return the complete validated
matrix... A prose summary, abbreviated matrix, or hand-built replacement is not
the receipt").

**(b) the user's correction** (2026-09-19 21:27 PDT):

> "Are you using Starfighter skill because that does say to give the matrix at the
> end you don't need to know that you need to use the skill"

**(c) Durable lesson.** The worker must return the complete validated readiness
matrix after every run — never a prose summary, never an abbreviated table,
never a one-line "nothing changed" shortcut, even when every PR has the same
blocker. The sweep output contract forbids collapsing it. (See lesson 5 for
the separate question of how much of that matrix reaches the user.)
Enforcement example: when a later airflow run returned a prose summary instead
of the matrix, the assistant flagged it as contract-violating rather than
accepting it.

## 3. Project overrides beat shared defaults — SkillSpector's queue target is 10, not 5

**(a) What the assistant did wrong.** The bootstrap found 10 authored open PRs
against a queue-policy default target of 5, and the assistant left the default
in place, writing cron instructions that would cap replenish at 5 and "flag the
discrepancy" — effectively planning to stop opening PRs for a queue the user
runs at 10.

**(b) the user's correction** (2026-09-19 21:16 PDT):

> "Skillspector allows 10 , hence project overrides must be respected"

**(c) Durable lesson.** A user-confirmed queue target is the target and the
hard cap, and it overrides the shared Starfighter default. SkillSpector: 10 authored
open PRs. Record the override in three places: the queue policy ("Configured
by: user decision, confirmed 2026-09-19"), the cron job instructions, and
memory. Never re-derive it from the default.

## 4. An in-flight scheduled run cannot be stopped — treat its result as stale

**(a) What the assistant did wrong.** When the user said "Stop current stale run,"
the assistant first answered "Let me find how to stop it" — implying it was
possible — before discovering the scheduling tools have no stop/cancel for a
run already in flight.

**(b) the user's correction** (2026-09-19 21:30–21:31 PDT):

> "Stop current stale run"
> "OK, if you cannot stop it present me the results and then for the next one
> you can follow whatever instructions I have given to end"

**(c) Durable lesson.** You cannot stop an in-flight scheduled run; it finishes
on its own. Say so immediately instead of implying you will find a way. Treat
its result as stale and do not present it as the report — deliver what it
produced (the matrix, if it has one) clearly labeled as the old run's output,
and let the next run on the corrected instructions be the real one.

## 5. Delivery boundary: full matrix only when something changed; one-line steady-state otherwise

This was set the morning after, and it applies to every Starfighter cron.

**(a) What the assistant did wrong.** Early crons delivered the full validated
matrix into chat on every run, including no-change runs — noisy at 30-minute
and then hourly cadence.

**(b) the user's correction** (2026-09-20 07:34 PDT, repeated 3x):

> "Give full matrix only when there is a change"

**(c) Durable lesson.** The worker still returns the full validated matrix every
run (needed to detect changes), but the user only sees the full matrix when
something changed since the previous run: a repair action, check transitions
(fail/pass), new or departed PRs, new/resolved blockers, or review activity.
On no-change runs he gets a one-line steady-state status instead (e.g.
"Steady state: 10/10 open PRs healthy, all checks green, no new review
activity, nothing repaired, queue full at cap."). Encoded into all Starfighter cron
job bodies, not just SkillSpector's. Upstream base movement alone is not a
change.

---

## Checklist for future cron/skill work

1. Job body = skill reference + verbatim skill command + scheduling bookkeeping
   (lock, activity entry, daily log). No paraphrased instructions. No custom
   reporting rules.
2. Worker returns the full validated matrix every run, verified with
   `verify_sweep_output.py`.
3. Project overrides (queue target, category order) recorded in the queue
   policy, the job, and memory; shared defaults never re-applied on top.
4. In-flight run? Can't stop it. Deliver its output labeled stale; the next
   corrected run is the real one.
5. Surfacing to the user: full matrix only on change; one-line steady-state on
   quiet runs.

These lessons are also recorded in `~/AGENTS.md` ("starfighter" section) and the
boundary rule in `~/MEMORY.md`; this file is the project-local copy with the
full correction history.
