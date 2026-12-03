# Superset bootstrap report

Bootstrapped: 2026-09-20 09:53 PDT (subagent, per the Bootstrap Project playbook).

## Project

- Canonical repo: https://github.com/apache/superset (owner `apache`, default branch `master`)
- Contributor fork: `git@github.com:{{you.github}}/superset.git`
- Working checkout: `~/workspace/superset` (origin `{{you.github}}/superset`, upstream `apache/superset`)
- At bootstrap the checkout was synced to upstream master `4511c138`.

## Clone notes

- Shallow clone, depth 50. The initial full clone failed on a transient
  index-pack error; SSH clone failed on access rights; HTTPS via the `gh`
  credential helper succeeded.
- Deepen the clone before any history archaeology is needed.

## Toolchain (verified on this host 2026-09-20)

- Python 3.12.3 (meets `>=3.11`)
- Node v24.20.0 (meets `^24.16.0`)
- `gh` authenticated as `{{you.github}}` (device flow, 2026-09-19; OAuth scopes
  `gist`, `read:org`, `repo`)

Not proven at bootstrap:

- `npm` is 10.9.4 while `superset-frontend` engines require `^11.13.0`
- `docker`, `pre-commit`, `uv` are not installed, so the `docker compose` dev
  lane, the pre-commit lane, and any uv-based lane are unproven until the
  first real contribution
- The branch-protection API returned 404 for this token, so the required-check
  list is unknown; the readiness check categories in the adapter were derived
  from a live PR's 66-check rollup instead

## Live queue at bootstrap (5/5 at cap)

| PR | Title | State |
|----|-------|-------|
| #44275 | docs | non-draft, master, no failing checks |
| #44273 | country-map Karelia | non-draft, master, no failing checks |
| #44271 | ui error messages | non-draft, master, no failing checks |
| #43806 | ui modal handles | non-draft, master, no failing checks |
| #43803 | docs release notes | non-draft, master, no failing checks |

All five were `REVIEW_REQUIRED`/`BLOCKED` on the maintainer review gate at
bootstrap. Replenish was a no-op (queue at cap).

## Follow-ups carried forward

- Cron `starfighter-repair-superset` (interval 1h, delivering to the setup side
  chat), goal `superset-pr-repair-and-replenish` (`goal_c591498ea814`).
- Queue target 5 (Starfighter default; no user-confirmed override).
- Head-specific approval/check gate: approvals and green checks are
  head-specific; preserve remote maintainer commits and refresh the PR head
  instead of carrying an older head's success forward.
