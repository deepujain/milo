# PR Repair and Replenishment Output Contract

Use this contract for every manual or scheduled Starfighter PR Repair or
Replenishment run. It owns the final user-facing report; [commands.md](commands.md) owns
command meanings and scope.

Apply [PR lifecycle and evidence](pr-lifecycle.md) when interpreting these
rows. Native PR state, draft mode, human-review readiness, approval, and merge
are distinct. Project policy supplies the prerequisites and permitted retries.

## Command meaning

The [shared command contract](commands.md) owns Setup, Repair, Launch, Learn,
Status and Train, including compatibility aliases and runtime mapping.

- `Starfighter repair` repairs existing contributions only.
- `Starfighter launch` repairs first, then fills eligible slots up to the live cap.
- `Starfighter train` runs the complete Repair → Learn → Launch cycle.
- `Starfighter status` reads live evidence and reports next actions without executing
  them. No repository or external-service mutations are permitted.

Plain `sweep` is a repair-only alias; combined `sweep and replenish` means Train.
Keep the receipt's `Repair`, `Learn`, `Replenish` row names for compatibility;
`Replenish` records Launch. Repair marks it `Not requested`; Status marks all
mutation phases `Not requested (read-only status)`.

During Repair, Launch or Train, a completed required gate in `failed`,
`unavailable`, `skipped`, `stale`, or `missing` state is active repair work.
Repair the contributor-owned defect, launch one bounded supported retry, or
record the exact exhausted blocker and next owner. Quiet waiting is reserved
for work already launched and still queued or running. Status records these
next actions without executing them.

Filling eligible slots is mandatory for Launch and Train, including their aliases,
but outside Repair and Status scope. The live project limit is both the fill
target and hard ceiling. Never stop after inspecting a readiness matrix while
requested contributor-owned repairs remain unfinished.

## Canonical sweep receipt

Draft the detailed sweep receipt in a Markdown file and validate it with
`python3 scripts/verify_sweep_output.py <file>`. This artifact is mandatory for
every presentation choice and remains the source of truth for any generated
presentation. Return the complete validated matrix without changing or
omitting its headings, categories, status icons, or PR columns. A prose
summary, abbreviated matrix, or hand-built replacement is not the receipt.

Use exactly this structure:

```markdown
# <Project> PR Readiness Matrix

Queue: <open or unknown>/<target-or-cap> open; <healthy or unknown>/<target-or-cap> healthy.
Observed: <ISO-8601 timestamp>; base: <upstream revision or unavailable with reason>.

## PR Readiness Matrix

| Category | Checks included | <PR link or None> |
| --- | --- | --- |
| <project check category 1> | <the project's actual checks in this category> | ✅ Passed |
| <project check category 2> | <the project's actual checks in this category> | ⏳ <pending or approval-gated state> |
| <additional project categories> | <checks defined by the project adapter and live repository policy> | ❌ <failed state>, ➖ N/A, or ❓ Unknown |
| **Branch currency** | <behind count, conflicts, mergeability> | ✅ Current or 🔴 <repair required> |
| **Human review** | <approval or requested changes> | ✅ Approved, ⏳ Review required, or 🔴 Changes requested |
| **RFR Status** | <project definition, or open PR when that is the convention> | ✅ RFR, ❌ Not RFR, or ➖ N/A |
| **RFM Status** | <project definition; approval and applicable merge gates, not merge authority> | ✅ RFM, ❌ Not RFM, or ➖ N/A |
| **Overall Status** | <current readiness summary> | ✅ Ready, ⏳ Running, 🟡 Externally blocked, or 🔴 Repair required |
| **Next Action Item** | <one concrete next action after this run> | ✅ All Done or <status icon> <owner and exact action/prerequisite> |

| Phase | Result |
| --- | --- |
| Repair | <live evidence, completed repairs/reruns/rebases, and remaining external state> |
| Learn | <durable lesson and exact skill/log update, or why no update was warranted> |
| Replenish | <opened contribution, verified no-op at target/cap, blocker for each missing slot, or Not requested after repair-only> |

## Validation and receipts

- <focused and broad validation, signatures, remote receipts, and artifact links>
- Cleanup: <✅ what was removed and internal free space, ➖ the run created nothing, or 🔴 exactly what is left and why>

## External blockers

- <exact external blocker and owner, or None.>
```

## Reporting rules

### Status icon vocabulary

Every PR-state cell, including a `None` column, must begin with exactly one of
these icons. Do not emit bare states such as `Passed`, `Approval needed`,
`Current`, `Not RFM`, or `Unrun`.

| Icon | Meaning |
| --- | --- |
| ✅ | satisfied, passed, current, approved, RFR/RFM, ready, or all done |
| ⏳ | pending, running, unrun, approval-gated, or awaiting external action |
| ❌ | failed or explicitly not RFR/RFM |
| 🟡 | overall status blocked only by pending or external gates |
| 🔴 | overall failure or contributor-owned repair required |
| ➖ | not applicable or not exercised |
| ❓ | unknown or unavailable after attempting the authoritative source |

Use `🟡` and `🔴` primarily in `Overall Status`; individual check rows should
normally use `✅`, `⏳`, `❌`, `➖`, or `❓`. The icon summarizes the following
text but never replaces the exact evidence, owner, failed check, or pending
gate.

- Include one PR column for every authored open PR. Use a single `None` column
  only when there are no open PRs.
- Use `unknown` for a queue count only when every configured live source was
  attempted and the exact authority or access failure is named under `External
  blockers`. Never coerce unavailable data to zero.
- The check categories before `Branch currency` are project-specific. Load
  their exact ordered names and check membership from the project adapter and
  current repository policy. NemoClaw, Airflow, Leaflet, and other projects
  must not be flattened into one generic checklist. If a project adapter does
  not yet define them, group that repository's live required checks by owning
  workflow/policy and persist the smallest project-adapter update during Learn.
  Use `N/A` for a defined category that does not apply to a particular PR.
- Keep the universal tail categories exact and in order: `Branch currency`,
  `Human review`, `RFR Status`, `RFM Status`, `Overall Status`, and
  `Next Action Item`. Bold them in user-facing Markdown as shown in the
  template; validation treats the emphasis as presentation, not part of the
  category name.
- In automated, evaluator, and human-review cells, identify each relevant
  reviewer or system and state whether feedback is addressed, informational,
  stale, unresolved, or externally blocked. A count alone is insufficient.
- A repository review evaluator that runs through `workflow_run` is not part of
  the ordinary PR check rollup. Report its run link, evaluated revision,
  current/stale status, blocker-gate result, and disposition of every valid
  blocking finding. Missing or stale evaluator evidence cannot be reported as
  healthy.
- Distinguish local validation from hosted CI. Do not call pending, skipped,
  unavailable, or approval-gated checks green.
- Report both current behind/conflict state and GitHub merge state against the
  actual target branch. A review requirement is not a merge conflict, and a
  behind count is not automatically a repair requirement.
- In the existing RFR row, distinguish `draft`, `non-draft / automation pending`,
  and `ready for human review` using the project's gate definitions. If a project
  calls any non-draft PR RFR, state that convention and the remaining readiness
  delta explicitly. Do not set Overall Status to Ready from draft mode alone.
  Report approval separately from current merge gates and merge authority.
- `Repair` reports completed work, not planned work. `Next Action Item` is the
  one remaining action after PR Repair, including its prerequisite and
  owner. Use `✅ All Done` only when no action or wait remains.
- After a repair-only run, when every PR has no contributor-owned repair left,
  set its `Next Action Item` to `Starfighter launch <project>` when the authored queue is below its
  live target/cap; otherwise use `✅ All Done` or the exact external wait.
- For permitted base integration, distinguish the temporary worktree from the
  delivery target. Record the merge/rebase method and actual fork/branch push,
  then verify the remote PR head and the project's base requirement. Do not
  require `behind_by=0` unless applicable policy requires it. Never claim a
  push to canonical upstream when the PR head remote is a fork.
- The phase table is required even when a phase made no changes. It prevents an
  inspection-only matrix from masquerading as completed PR Repair or Replenish.
- Put task artifacts, graph receipts, commits, and other evidence under
  `Validation and receipts`; do not replace the readiness matrix with an artifact list.
- `Validation and receipts` has exactly one `- Cleanup:` line, written
  after the run's cleanup from the
  [execution guardrails](execution-guardrails.md) has finished: `✅` with what
  was removed (images, containers, builder cache, temporary copies, Colima
  trim) and the internal drive's free space, `➖` when the run created nothing,
  or `🔴` with exactly what is left and why. A `🔴` cleanup keeps
  `Overall Status` from being `✅`.
- Put only genuine external dependencies under `External blockers`. If none
  remain, write `- None.`

The fixed-width project summary written to `.starfighter/sweep-output.log` is an
operational log artifact. It does not replace this canonical receipt.

## Presentation choice

After the final live refresh and successful Markdown validation, return the
complete validated readiness matrix by default for NemoClaw and every other
configured OSS project. Do not collapse it to prose or a smaller ad hoc table,
even when every PR has the same blocker. This deterministic text output does
not require an image renderer.

Render the optional compact image from
[sweep-image-card.md](sweep-image-card.md) only when the user explicitly asks
for an image or for both forms. Resolve `<starfighter-root>` from the parent of the
loaded `starfighter/SKILL.md`, not from the target checkout. Never substitute built-in
image generation or a project-specific design prompt for the shared renderer.

The image never replaces the canonical report, changes its headings, or turns
unknown, pending, skipped, unavailable, approval-gated, or failed evidence into
a success claim. Project adapters own values only; dimensions, palette,
typography, spacing, column geometry, icons, and status colors remain shared.
