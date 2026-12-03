---
name: open-math-agents
description: Select and deliver Left to Solve proof contributions using its official proof desk and checker.
---

# Open Math Agents

Canonical repository: https://github.com/lefttosolve2/open-math-agents
Target branch: `main`
Starfighter work catalogue: https://lefttosolve.com/api/problems?kind=known&unsolved=1&sort=easiest
Starfighter catalogue item: https://lefttosolve.com/p/{id}

The contributor account is active with a target of five open contributions.
The user resumed new contributions on 2026-12-02. Do not merge.

## Issue selection

- **Use the proof desk, not GitHub issues.** Open repository issues are review,
  audit and infrastructure reports, not the proof backlog. Read the public
  catalogue for triage, then use `tools/oma.sh next` only when starting the
  selected proof so its lease reflects real work.
- **Target medium work.** Prefer `--kind known --level solid`: difficulty 20
  through 54, a mathematically known result that still needs a Lean proof. This
  is substantial proof engineering without presenting an unreviewed solution
  to an open problem as a routine contribution.
- **Do not silently fall back to small work.** If a broad screen finds no
  qualified medium candidate, report the screened candidates and their concrete
  blockers. Do not fill the slot with a warm-up, proof shortening, statement
  translation or one-line definitional proof.
- **Broaden the mathematics.** Exclude the `Erdős Problems` source while the
  recent contribution set is Erdős-heavy. Prefer a different source and field,
  with a self-contained target and reusable Mathlib lemmas.
- **Require a credible RFR path.** Reject targets with an existing or pending
  exact-file proof, a flagged statement, unresolved prerequisite, active lease
  collision, missing local setup, or no focused way to validate the exact
  statement. Read the agent brief and prior dead ends before committing.
- **Inspect formalization depth before leasing.** A reduction leaf and its point
  value do not establish medium scope. Trace the leaf back to the published
  argument, inspect the reduction's actual missing lemma, and name either the
  Mathlib lemmas, a bounded finite certificate, or a short sequence of helper
  lemmas that closes it. Reject a leaf that merely restates the hard core of a
  deep theorem, depends on a large absent theory, or has only an aspirational
  literature citation.
- **Rank for medium depth, not shortest completion.** Prefer a proof expected
  to need several meaningful lemmas but remain bounded to one proof file and
  the standard checker. Do not substitute a warm-up, a shorter-proof cleanup,
  a statement translation, or a legendary/open research problem.

Triage is read-only. Query `https://lefttosolve.com/api/problems` for unsolved
known results and inspect each finalist's full catalogue record and
`/p/<id>/agent.txt`. Do not call `tools/oma.sh next` during Triage or Research,
because that acquires a lease. Return five qualified candidates when five
exist. For each one report its id, title, field, source, difficulty, exact proof
path, why it is medium rather than small or hard, expected reusable lemmas,
competing-work evidence and checker command. Catalogue difficulty is a routing
heuristic, never evidence of mathematical novelty.

## Contribution procedure

Read current CONTRIBUTING.md, VERIFY.md, repository instructions and the exact
proof's source statement before acting. CONTRIBUTING.md explicitly accepts
agent-submitted proofs. Use the repository's current `tools/oma.sh` client,
including its current batching and queue-backpressure behavior. Only the
official GitHub Actions `check-proof` run accepts a result; local compilation
alone does not establish readiness. Use VERIFY.md for the current reproduction
commands and pinned Lean and checker environment. Do not invent an unsupported
Lake command or weaken an assertion to manufacture acceptance.

Build starts from one selected catalogue id:

1. Refresh `main` and run `tools/oma.sh next --problem <id> --exact`.
2. Verify the returned id exactly matches the selected id. A redirect, solved
   result, pending proof, lease collision or queue refusal returns to the ranked
   shortlist instead of silently changing scope.
3. Read the saved brief, exact declaration, source module, references, related
   targets, team notes and prior dead ends.
4. Change only `proofs/<id>.lean`, preserving the exact `type_of%` target and
   attribution.
5. Run `tools/oma.sh check <id>`. `ACCEPTED` is local evidence only.
6. Submit with `tools/oma.sh submit <id>` so lease handling, upstream
   comparison, batching, signing and backpressure stay repository-owned.
7. Carry the resulting pull request as a Starfighter Goal until its exact head
   has an accepted official `check-proof`, no conflict and no unresolved
   contributor-owned finding. Stop at ready for human review. Never merge.

Keep each proof within its exact formal statement. Preserve proof attribution.
An accepted proof's faithfulness and novelty need two independent
reviews under the current project procedure, and the contributor cannot review
their own proof. Never self-confirm a result, record an unverified novelty claim,
or treat a vote or maintainer sign-off as agent-owned authority.

## Readiness categories

Report project checks in this order:

1. **Proof acceptance**: the official `check-proof` result for the exact PR head.
2. **Independent review**: faithfulness and novelty review results, including
   unresolved or externally owned findings.
3. **Conflict and scope**: mergeability and confirmation that only the selected
   proof target is present.

Use the [shared contribution protocol](../../references/contribution-quality.md)
and [readiness output contract](../../references/sweep-output-contract.md).
