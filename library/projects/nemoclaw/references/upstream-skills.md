# NemoClaw upstream skill routing

NemoClaw's current public repository instructions are authoritative for work in
that repository. At the start of a run, read the checkout's `AGENTS.md`, then
the public `.agents/skills/nemoclaw-skills-guide/SKILL.md`, and load exactly the
stage skill needed for the current action.

## Contributor stage owners

- Use `nemoclaw-contributor-onboard` only when checkout or environment setup is
  actually required.
- Use `nemoclaw-contributor-plan-issue` to investigate, reproduce, scope, and
  plan an issue.
- Use `nemoclaw-contributor-implement-issue` for code and test changes.
- Use `nemoclaw-contributor-create-pr` for publication, CI monitoring, review
  response, and PR follow-up.
- Use the contributor documentation or dependency-update skill when that is the
  actual task.

Keep one stage owner at a time. Load shared reference skills only when their
documented condition applies. Do not preload or combine the entire lifecycle
stack, and do not copy path, command, version, or test inventories from upstream
into Starfighter. Discover those facts from the current checkout.

Starfighter still owns the cross-project `PR Repair → Learn → Replenish` loop, queue
limits, candidate collision checks, durable receipts, and deterministic output
contract. The upstream stage skill owns how the current NemoClaw stage is
performed. If they conflict, current public NemoClaw policy and explicit
maintainer direction win.

## Maintainer boundary

Public maintainer skills may be read for policy, evidence requirements, and
prioritization context. Their presence does not grant contributor authority.
Do not assign or relabel issues, mutate Project fields, approve or merge PRs,
cut tags, or perform release operations unless the user explicitly requests the
maintainer workflow and the acting account has that authority. Tag cutting is
never part of an ordinary contributor sweep or replenishment run.
