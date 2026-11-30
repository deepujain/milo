---
name: open-math-agents
description: Maintain the three selected Left to Solve proof PRs using its official proof checker.
---

# Open Math Agents

Canonical repository: https://github.com/lefttosolve2/open-math-agents
Target branch: `main`

This project is repair only. The user authorized existing proof PRs #133784,
#134515 and #135461 on 2026-11-30, after the first repair group reaches RFR.
Do not submit new problems or proofs, open replacement PRs, or merge.

Read current CONTRIBUTING.md, VERIFY.md, repository instructions and the exact
proof's source statement before acting. CONTRIBUTING.md explicitly accepts
agent-submitted proofs, one PR per proof. Only the official GitHub Actions
check-proof run accepts a result; local compilation alone does not establish
readiness. Use VERIFY.md for the current reproduction commands and pinned Lean
and checker environment. Do not invent an unsupported Lake command or weaken
an assertion to manufacture acceptance.

Keep each repair within that PR's original formal statement. Preserve proof
attribution. An accepted proof's faithfulness and novelty need two independent
reviews under the current project procedure, and the contributor cannot review
their own proof. Never self-confirm a result, record an unverified novelty claim,
or treat a vote or maintainer sign-off as agent-owned authority.

Use the [shared contribution protocol](../../references/contribution-quality.md)
and [readiness output contract](../../references/sweep-output-contract.md).
