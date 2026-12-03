---
name: starfighter-pr-review
description: Default exact-revision review and repair protocol for projects without their own review skill.
---
# Starfighter PR review

Use alongside the project's contribution and review guidance. Project-specific review criteria take precedence over generic criteria, within the run's permitted scope.

1. Read repository instructions, the linked issue, current diff, relevant callers, tests, and prior feedback. Record base and head SHA and whether local changes are present.
2. Review for reproducible regressions in correctness, security, lifecycle, compatibility, configuration, and tests. Findings need a file, line, concrete trigger, impact, evidence, and a focused repair. Do not invent findings to satisfy a quota. Distinguish pre-existing problems and optional preferences from blocking defects.
3. If findings exist, return NEEDS_PATCH. A permitted patch pass repairs only supported findings and validates the affected behavior. Re-review the complete updated diff, including the patch. Repeat review → repair → review until no blocking findings remain. Never call a patch successful without re-reviewing it.
4. Return ALL_CLEAR only when the reviewed revision has no actionable blocking findings and all applicable review criteria were evaluated. Missing context or inability to validate yields BLOCKED, not ALL_CLEAR. Report limitations and checks still required.
5. ALL_CLEAR advances to Checks, never directly to merge. Checks must cover the same reviewed revision. New commits or local patch changes invalidate prior clearance. A local patch is not the remote PR; remote CI does not validate an unpublished patch.

Review-only runs do not edit files. Patch runs cannot publish, push, merge, or expand scope unless the enclosing task explicitly permits it. A single local action does not imply an autonomous delivery loop.

## Report

- Verdict: ALL_CLEAR / NEEDS_PATCH / BLOCKED
- Reviewed revision and local diff identity
- Findings with evidence and repairs
- Validation completed and limitations
- Remaining checks and next action
