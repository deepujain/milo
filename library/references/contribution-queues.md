# Contribution Queue Policy

Use [commands.md](commands.md) for scope: this full queue procedure applies to
Launch and Train. Repair stops after existing-PR maintenance; Status is read-only.

A contribution queue keeps a project supplied with independently healthy open
PRs or patches. It is not a license to create duplicate work or ignore a
contributor-actionable problem on an existing branch.

## Project policy

Each project may configure `projects/<slug>/references/queue-policy.md` with:

```markdown
# <Project> contribution queue policy

Target healthy open contributions: <X>
Repository or contributor maximum: <Y or unknown>
Configured by: <policy source or user decision>
Refresh trigger: <when target/limit must be rechecked>
```

The target is a desired number of healthy, non-overlapping contributions. The
maximum is a hard limit verified from current project policy. If no target is
configured, use a default target of **5**, unless current project policy sets a
lower maximum. If target or maximum conflict with live policy, live policy wins.

The policy file holds policy only: the header above and dated policy
corrections. Append dated sweep state, queue snapshots and per-PR observations
to `docs/sweep-history/<slug>.md` at the Starfighter root (slashes in the slug become
dashes). Every run reads the policy file; read the history only when a decision
needs a specific earlier observation.

## Healthy means

A contribution counts toward the target only when it has an open source PR or
patch and no remaining contributor-actionable conflict, review finding,
signature defect, failed in-scope validation, or unaddressed stale state. A
maintainer-only runner gate may be accurately recorded without freezing
independent replenishment, but it is never described as green.

## Independence rule

Treat each open contribution as its own workstream. A failed CI run, review
finding, stale base, merge block, or maintainer-only gate makes that PR
unhealthy and requires its own repair or classification. It does **not** pause
candidate discovery, implementation, validation, or publication for another
independent slot.

Continue replenishing after the affected PR has been handled or accurately
classified. Stop the whole queue below target only when the same blocker applies
to every remaining slot: a verified project or contributor maximum, missing
publication authority, a shared environment failure, or no qualified
non-overlapping candidate after a complete screen.

## Sweep and replenish procedure

1. Reconcile departed contributions. Inspect their final state and source
   evidence before calling a closure a lesson.
2. Maintain every open authored contribution first: reviews, check failures,
   conflicts, signatures, current-head state, and source policy changes.
3. Run the bounded continuous-learning scan for new outcomes that affect the
   next decision.
4. Count healthy open contributions against the configured target, or the
   default target of 5, and the verified maximum.
5. For each missing slot, screen candidates for issue/PR/file overlap and linked
   development, then complete local implementation and validation independently.
6. Immediately before each publication, query the live authored open queue and
   the repository's current contributor maximum.
7. Publish independently validated, non-overlapping contributions until the
   lower of the configured target and live contributor maximum is reached. Do
   not add a time-based publication gate unless the repository or user explicitly
   requires one.
8. Stop when the target or maximum is reached, no qualified non-overlapping
   candidate remains, a concrete external blocker applies, or the sweep's
   project maximum is reached.
9. Record each slot as open, in progress, or unavailable
   with evidence. A candidate list, local branch, or status-only report never
   fills a slot.

## Scheduling

When the user requests recurrence and the client provides a scheduler, use the project-specific target and the
[sweep-and-replenish continuation prompt](../automations/continuation/sweep-and-replenish-prompt.md).
The scheduler replays the task; it does not grant broader authority. It may
maintain and create contributions only within the configured target, project
policy, and user-granted publication authority.
