---
name: open-math-agents
description: Select and deliver Left to Solve proof contributions using its official proof desk and checker.
---

# Open Math Agents

Canonical repository: https://github.com/lefttosolve2/open-math-agents
Target branch: `main`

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
- **Fall back to small work after medium exhaustion.** If a current, broad
  screen finds no qualified medium candidate, use `--kind warmup --level
  warmup` and prefer difficulty below 20. Keep the non-Erdos and credible-RFR
  gates. Prefer a compact mathematical argument with reusable lemmas over a
  statement translation, proof shortening, or one-line definitional proof.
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

## Contribution procedure

Read current CONTRIBUTING.md, VERIFY.md, repository instructions and the exact
proof's source statement before acting. CONTRIBUTING.md explicitly accepts
agent-submitted proofs, one PR per proof. Only the official GitHub Actions
check-proof run accepts a result; local compilation alone does not establish
readiness. Use VERIFY.md for the current reproduction commands and pinned Lean
and checker environment. Do not invent an unsupported Lake command or weaken
an assertion to manufacture acceptance.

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

Use the [shared contribution protocol](../../references/contribution-quality.md)
and [readiness output contract](../../references/sweep-output-contract.md).
