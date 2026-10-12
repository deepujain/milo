# Superset learning log

## 2026-09-23 15:33 run - maintainer design-level change requests stay the user-owned on his active branch

- A maintainer change request that reframes shipped behavior (gabotorresruiz
  on #44558: ResponseSizeGuardMiddleware's 50KB default budget kills default
  PNG previews, measured 128,944 bytes vs 50,000 limit on the branch) on a
  branch the user is actively editing himself (his own push+replies at
  21:10-21:11Z) stays the user-owned: name the reviewer, the exact blocker,
  the three reviewer-offered options (excluded_tools + README note, MCP image
  content block, bounded output + documented ceiling), and the required
  middleware-level test, but do NOT push a design fix that could collide with
  his in-flight work. The non-blocking executor/semaphore note is his call too.
- Mechanical reviewer suggestions with exact code are fair repair work when
  the user has not touched that branch that day: EnxDev's two #44556 nits
  (tooltip revert + toMatchObject warning pin) were applied as c313d0e0 with a
  node-harness truth-table check, pushed, and replied on. No em dash in any
  outbound GitHub prose.

## 2026-09-23 14:33 run - user-owned pushes need zero salvage action

- the user repairs his own Superset PRs directly when bot findings are actionable:
  on #44557 he addressed both of Bito's additional suggestions with a refactored
  fix commit ("fix(dashboard): defer chart mount until dashboard hydration"),
  and on #44558 he addressed Bito's dimension-description suggestion with a docs
  commit ("docs(mcp): describe PNG preview dimensions"). Both pushed and replied
  on the threads himself. When a same-day push on a queued PR is authored by
  the user (commit author/committer = {{you.name}}), treat the head change as his
  owned work: take zero salvage action, report the new head and the finding it
  addressed, and let CI settle. This mirrors the standing posture: when he
  takes a step into his own hands, my version of the work ends instantly.


## 2026-09-21 16:33 run — first merges and first maintainer approval

- First two merges observed in this queue: #44271 (16:05 PDT) and #43806
  (16:27 PDT), merged by ASF committers after maintainer review.
- First human maintainer approval: rusackas on #43803 (23:26Z).
- Push workaround for the token's missing `workflow` scope: base new
  branches on fork `origin/master` so pushed commits do not touch
  `.github/workflows/*`. SSH push is blocked on this host.

## 2026-09-21 16:33 run — pre-commit on this host

- Pre-commit partially proven: `oxfmt (frontend)` and `oxlint (frontend)`
  pass on changed files. `type-checking-frontend`, `custom-rules-frontend`,
  and `stylelint` hooks fail environmentally (no node_modules in
  `superset-frontend`), not from the change under test.

## 2026-09-21 16:33 run — local validation pattern

- For a frontend-only fix, a standalone `tsc --noEmit` on the changed files
  plus a small node logic harness replicating the upstream function exactly is
  sufficient local validation when the repo's Jest lane is unproven on this
  host. (#44507: harness verified `BigInt('1425300509404304697') -> 1.24EiB`
  plus sampled pre-existing test expectations.)

## 2026-09-21 21:33 run — replenish screening

- When the `#bug` backlog is exhausted, widen in this order:
  `good-first-issue` pool, `ai-candidate` pool, recent issues, title-keyword
  search (e.g. "regression").
- An open covering PR disqualifies an issue even if otherwise qualified.
- Deferred issues are ineligible replenish candidates even when accepted.
- Infra-only issues and issues needing headless-unavailable visual validation
  are disqualified.

## 2026-09-21 21:33 run — stale fork master

- Fork `origin/master` is stale at `577654cd` (2026-03-09) and must NOT be
  synced to upstream/master: pushing would carry upstream
  `.github/workflows/*` changes and be rejected (gh token lacks the
  `workflow` scope). Branch new work from the stale tip; the three-dot PR
  diff stays clean.

## 2026-09-22 09:33 run — check-state provenance

- #44507's pinned CI failures were re-provenanced as upstream base breakage
  against unchanged base `156549ff` by comparing with master push runs
  (babel-extract identical on master). Only failures not reproducible on
  master belong to the contributor.

## 2026-09-22 - new UI strings and template drift

- Register new translatable UI strings in `superset/translations/messages.pot`
  and run the exact pinned Babel extraction before publication. Staged frontend
  hooks do not catch missing template entries. [PR #44556's Babel job](https://github.com/apache/superset/actions/runs/35822436181/job/107056960150)
  identified two new Bar-control strings alongside an unrelated base-message
  rename; keep the fix scoped to owned entries and compare residual drift with
  the actual base rather than assuming every extraction failure is baseline.

## 2026-09-23 06:33 run - empty-commit push is the workflow-scope-safe CI retrigger

- When the base adds or changes files under `.github/workflows/`,
  `gh pr update-branch` fails for the workflow-scope-less OAuth token
  ("refusing to allow an OAuth App to create or update workflow
  `.github/workflows/frontend-bundle-size-nightly.yml` without `workflow`
  scope") because the server-side merge counts as touching workflow files.
  An empty-commit push retriggers CI against the current base anyway:
  GitHub computes a fresh merge commit per push against current master, so
  the new CI run picks up base fixes (here: #44574's regenerated
  messages.pot) without the push itself touching any workflow file. This is
  the correct retrigger path whenever update-branch is scope-blocked.
- When a tracked upstream fix PR closes, read the author's close comment
  before assuming the underlying issue is unresolved: rusackas closed
  #44547 as redundant ("#44574 already landed the same regeneration and
  it's on master now"), i.e. the drift was fixed by a different PR, not left
  open. Verify the replacement's merge commit is an ancestor of the current
  base before retriggering.

## 2026-09-23 02:33 run - bot "Additional Suggestions" can be valid maintain work

- Bito's non-"Actionable" additional suggestion on #44556 (missing
  logAxis=false/stack=Stack row in the PR's own new test.each truth table)
  was a valid test-completeness point on the current head and was fixed in
  code (commit eb418e31). Before pushing a test-only change, verify the
  expected value against the exact implementation formula with a node
  harness, since the Jest lane is unproven on this host.
- #44559 bito triage reinforces the 2026-09-23 00:45 lesson: verify bot
  type-level claims against primary evidence before acting. The
  SharedControlAlias widening claim was checked against the pre-PR
  annotation (Record<string, SharedControlConfig<any>>, keyof already
  string) and found pre-existing, not a regression; no code change.

## 2026-09-23 00:45 run - CORRECTION: the RegisteredControl intersection was load-bearing

- The 2026-09-22 23:33 note claiming Bito's "redundant no-op type alias"
  finding was "half-right" was WRONG. CI lint-frontend on #44559 proved it:
  a TypeScript object spread does NOT propagate an index signature into the
  inferred object type. Dropping the
  `typeof controlConfigs & Record<string, RegisteredControl>` intersection
  collapsed `keyof typeof sharedControls` from `string` to the literal key
  union, breaking `SharedControlAlias` assignments (string literals in
  controlSetRows, e.g. `matrixify.tsx` sections). The intersection is
  load-bearing; it was restored in 871b9e6a. Lesson: bot-review premises
  (even ones the reviewer itself re-confirms) must be re-verified against
  primary evidence (the actual CI job) before acting on them. Never trust a
  type-level "the spread already gives you X" claim without checking what
  tsc actually infers.
- ruff C901 on this host: `pip install --break-system-packages ruff` works in
  this sandbox (ruff 0.16.8 installed 2026-09-23); verified the #44558 fix
  (`--select C901,E,F,I,W,N` clean, `ruff format --check` clean) before push.
  isort order: `from collections.abc import ...` sorts before
  `from io import ...` before `from typing import ...`.
- The `unit-tests (current)` + `Python Unit Test Results` failures on #44556
  and #44558 root-caused to `tests/unit_tests/scripts/translations/
  check_pot_drift_test.py:155` ("1 string(s) in source missing from
  messages.pot") - the same upstream base drift as babel-extract, not
  contributor code. Same provenance rule as babel-extract: fails identically
  for reasons in the base, tracked by upstream #44547.

## 2026-09-22 23:33 run - base pot drift is external; track the upstream fix

- When babel-extract fails identically on unrelated upstream PRs (verified on
  #44554), the drift is base breakage, not contributor-owned: upstream
  7dd70eaf changed a source string without regenerating messages.pot. Do not
  sweep the unrelated base strings into our PRs; track the upstream regen PR
  (rusackas's #44547) and, after it merges, trigger fresh CI on our PRs with
  a new push or update-branch: re-running failed jobs reuses the stale merge
  commit and will not pick up the fixed base pot.
- Bot-review triage, verified this run: codeant-ai's auth-swallow finding on
  #44558 was valid (SupersetSecurityException from raise_for_access fell into
  the broad except Exception -> RenderError; fixed by catching it explicitly
  and mapping to Forbidden, test tightened to assert the contract). Its PNG
  error-ordering finding was not a contract violation (every precondition
  still resolves to the correct error type; NotFound for a missing chart is
  correct) and its cancellation finding is a known bounded limitation
  (screenshot timeout + finally cleanup; thread cannot be cancelled
  mid-render). Bito's "redundant no-op type alias" on #44559 was half-right:
  the alias/intersection were redundant (spread already injects the index
  signature), but the PR's intent was achieved versus the old
  Record<string, SharedControlConfig<any>> annotation; simplified to the
  inferred literal type.
- Shallow-clone worktree quirk on this host: two simultaneous `git worktree
  add` operations fail on the second ("Could not reset index file to
  revision 'HEAD'"); add worktrees sequentially, removing each before adding
  the next.
