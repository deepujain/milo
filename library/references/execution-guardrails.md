# Execution guardrails

These rules apply to every code change in every project. A project adapter adds
only its deltas, such as a branch, artifact or communication rule that differs
from this list. Where an adapter or upstream project skill is stricter, it wins.

- **Think before coding.** Do not silently assume issue scope, reviewer intent,
  or the right fix direction. If the issue or tracker comments, PR comments,
  linked work, docs, or overlapping open PRs point in different directions,
  stop and resolve that ambiguity before editing code.
- **Simplicity first.** Ship the smallest change that fixes the reported
  problem. Do not add new knobs, abstractions, cleanup refactors, or speculative
  edge-case handling unless the issue or a reviewer explicitly calls for them.
- **Surgical changes.** Touch only the files and lines that trace directly to
  the issue, failing check, or requested review follow-up. Clean up only fallout
  caused by your change; do not restyle or "improve" unrelated nearby code.
- **Goal-driven execution.** Work in a tight verify loop: identify the concrete
  failure, implement the smallest fix, run the narrowest relevant validation
  first, then widen to the checks the project requires. For open PR work:
  inspect comments, checks and conflicts, then fix, update the base when
  permitted, rerun focused validation, push, and re-read checks and reviews.
  Public PR communication follows the project's receipt rules; it is not a work
  log.
- **Make human intervention exceptional.** Keep working until the branch is
  merge-ready or blocked by permissions, unavailable logs or credentials,
  maintainer design direction, or a local environment limitation that cannot be
  worked around safely.
- **Parallelize by PR when it helps.** When a sweep covers several open PRs and
  parallel work would reduce latency, split work by PR so each agent owns one
  branch, comment and CI loop.
