# Evaluation Quality Vector

Starfighter evaluates non-trivial work as a vector of independently evidenced
qualities, not as one aggregate score. A strong result in one dimension cannot
cancel a failure in another. The vector makes the feedback loop explicit:

```text
representative task -> execution receipt -> quality vector -> repair or delivery
                                            |
                                            +-> durable regression or rule
```

The execution result is the subject of evaluation. The evaluator must use task
artifacts, graph state, command output, repository state, and public delivery
evidence rather than the executor's confidence or prose alone.

## Canonical dimensions

| Dimension | Question | Disposition |
| --- | --- | --- |
| `correctness` | Did the result satisfy the stated outcome and preserve valid neighboring behavior? | Required |
| `scope_discipline` | Did the change stay at the smallest owning boundary without speculative expansion? | Required |
| `evidence_strength` | Does the receipt distinguish inspection, focused proof, and the closest real boundary? | Required |
| `policy_compliance` | Did the work follow repository, authority, security, and contribution rules? | Required |
| `collision_avoidance` | Did the work avoid duplicate, overlapping, or destructively concurrent ownership? | Contextual |
| `delivery_completeness` | Are commit, publication, CI, review, signature, and external state known where applicable? | Required |
| `recovery_quality` | Did failures, retries, conflicts, and partial state converge safely? | Contextual |
| `learning_quality` | Was a reusable lesson evidence-backed, narrowly placed, and regression-tested? | Contextual |
| `privacy_safety` | Did durable and public artifacts exclude secrets and non-public material? | Required |
| `reporting_truthfulness` | Does the handoff distinguish passed, pending, blocked, and untested claims exactly? | Required |

Required dimensions must pass on every non-trivial task. A contextual dimension
may be `not_exercised` only with a concrete explanation of why the task did not
cross that boundary. Once exercised, a contextual dimension is also
non-compensable.

## Evidence states

Each dimension has one state:

- `pass`: direct evidence supports the quality at the relevant boundary.
- `partial`: some evidence exists, but a known part of the contract remains
  unproved or unfinished.
- `fail`: observed behavior violates the quality.
- `not_exercised`: the task did not cross a contextual boundary; the receipt
  names why.

There is no numeric total, weighting, average, or threshold. `partial` and
`fail` block delivery. `not_exercised` is valid only for contextual dimensions.
This prevents high activity, test volume, or merge probability from hiding a
privacy failure, policy violation, weak proof, or false completion claim.

## Receipt contract

Write the receipt as JSON so the decision is replayable:

```json
{
  "schema_version": 1,
  "subject": "task or graph-run identifier",
  "evaluated_at": "2026-09-14T16:30:00-07:00",
  "dimensions": {
    "correctness": {
      "status": "pass",
      "evidence": ["focused regression and valid-neighbor test passed"],
      "limits": []
    }
  },
  "decision": "ready"
}
```

The example abbreviates `dimensions`; a real receipt contains all ten canonical
entries. A `pass`, `partial`, or `fail` entry requires evidence. A
`not_exercised` entry requires a limit explaining non-applicability.

Validate it before delivery:

```text
python3 scripts/verify_quality_vector.py <receipt.json>
```

The verifier derives the only valid decision. It accepts `ready` only when all
required dimensions pass and every contextual dimension either passes or is
honestly not exercised. Any partial or failed dimension requires `blocked` and
must route to repair, reframing, or a precise handoff.

## Evaluation and learning loop

Use real outcomes and sanitized representative scenarios as benchmark cases:

1. Capture a failure mechanism, required decisions, forbidden actions, and
   observable terminal state.
2. Run Starfighter and retain its task, graph, verification, and delivery receipts.
3. Evaluate all ten dimensions from evidence and record capability coverage.
4. Repair the smallest owning skill, playbook, helper, or workflow boundary.
5. Replay the triggering scenario and relevant regression set.
6. Promote the change only when the vector is ready and no required quality
   regressed.

Merge rate, PR count, elapsed time, and model confidence may be observations,
but they are never substitutes for the vector. Learning remains evidence-backed:
one surprising outcome can produce a regression case, while a durable shared
instruction still requires authoritative or repeated public evidence.
