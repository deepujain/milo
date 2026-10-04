---
name: stalled-pr-decision
description: Decide the next move for an open PR that has stopped making progress. Reads the PR's whole history, finds the one thing that actually holds it, and picks a single decision with evidence. When the decision is a handoff, writes the findings so a reviewer and their agent can decide without redoing the investigation. Read-only.
---
# Stalled PR decision

Use when a PR keeps cycling (repairs that change nothing, a check that stays red,
a draft that never exits, a review that never comes) and the user, often a
maintainer, wants a decision instead of another loop. Use after the project
adapter and the project's own review or PR skills; where they are stricter they
win. Read-only: never push, comment, request reviewers, dispatch workflows, label,
approve or merge. Propose those actions for the user to confirm.

## 1. Read the whole history

- Every Pulsar run on the PR that Pulsar supplies: what each tried, whether the
  head changed, and the next step it left.
- Commits and force-pushes, draft and ready transitions, and how long each state
  lasted.
- Every check on the current head, and which of them the default branch's rules
  require. A red check that is not required is advisory, however loud it is.
- Advisor and bot output: download the artifacts or logs, not just the summary
  line. Count blocking findings separately from recommendations.
- Review threads (resolved or not), change requests, maintainer comments and
  review requests, with dates.
- Linked issues, epics and PRs the change depends on or overlaps, and their state.
- Any earlier attempt at the missing evidence (for example a manual run that
  failed at setup rather than on the test).

## 2. Name what holds it

Exactly one of these is the binding constraint. Prove it with evidence and rule
out the others.

| Constraint | Shows up as | Fixable by more code? |
|---|---|---|
| Code defect | A blocking finding, a failing required check, or a change request that still applies to the current head | Yes |
| Missing evidence | A gate wants a run nobody has produced, such as a manual-only E2E, a hardware lane or a maintainer-dispatched job | No: produce the evidence |
| Tooling or process gap | A gate that cannot pass for any code, such as an advisor that cannot select the job it asks for, or a check misconfigured for forks | No: hand off with the gap named |
| Dependency | A prerequisite PR or issue not yet merged, or an epic decision pending | No: wait or stack |
| Maintainer decision | A design, scope or policy question only a maintainer can settle | No: escalate it |
| Review bandwidth | Every gate the branch rules require passes, threads are resolved, and nobody has reviewed | No: request review |
| Obsolete | Main already contains the fix, or another PR supersedes this one | No: close with the evidence |

A red check is a code defect only when a code change can turn it green. If the
same red result would follow any code, it is a tooling gap.

## 3. Decide

Choose one decision and say why the others do not apply:

- `handoff-review`: request human review now, with the findings.
- `run-evidence`: produce the missing evidence first, naming the exact workflow,
  inputs, commit and head, and what a pass and a failure would each mean.
- `repair`: one more repair is justified, naming the exact defect and the test
  that proves the fix. Choose this only when the defect is new or a previous
  repair missed it; never for the same finding twice.
- `wait-dependency`: name the dependency, its owner and what unblocks it.
- `escalate-decision`: name the question, the options and a recommendation.
- `close`: name the commit or PR that makes this one obsolete.

`run-evidence` and `handoff-review` often go together: start the evidence and
request review at the same time, so the reviewer sees the result when it lands.
Do not hold a handoff for evidence that only a maintainer can produce.

The PR's author cannot approve it. When the user is a maintainer and also the
author, the decision still needs another reviewer.

## 4. Write the handoff for the reviewer and their agent

A handoff comment must let a reviewer, or the agent reviewing for them, decide
without repeating the investigation:

- The head and base SHAs the findings apply to.
- What passed, with the required checks named.
- The binding constraint and its evidence, with links to runs, artifacts and
  file paths.
- What is not a blocker and why (for example: advisory, not required by branch
  rules; recommendation, not a finding).
- The evidence that is still pending, with a placeholder for its run link.
- The decision needed from the reviewer, in one line.

Keep it factual and short. No praise or filler, no work log, and no claims the
evidence does not show. If the project forbids AI-written community comments,
say so: the comment is a draft for the user to rewrite.

## 5. Reviewers

Suggest people who can approve: code owners of the touched paths, then the most
frequent recent committers to those paths, then recent approvers in the
repository. Never suggest the author. Say why each was suggested.
