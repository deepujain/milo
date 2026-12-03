# NemoClaw learning decisions

## 2026-11-30: repair scope at publication

Source: https://github.com/NVIDIA/NemoClaw/pull/14517

- Advisor repair expanded a narrow address-pin fix into behavior previously
  rejected for the same issue. Freeze the publication scope using prior
  dispositions and hand back proposals that require a wider contract.
- Merged the separate late-finding exception into the rule that fixes within
  the locked outcome stay in scope. Net change in the adapter is three lines added.

## 2026-10-20: configuration isolation and unavailable E2E coverage

Source: https://github.com/NVIDIA/NemoClaw/pull/13504
Classification: verified repair and authoritative maintainer disposition.

- Adopted: bind configuration lookup to a fixture-owned root and validate with
  conflicting inherited XDG configuration. Shard 8 failed on `62f2303`;
  `2026-10-20/loop-4` reproduced the exact failure and verified `72853c3`.
  Decision changed: a temporary HOME alone no longer establishes isolation.
- Merged: consolidate selective E2E classification into the recommendation rule
  in `repair.md`. Supported qualification can proceed when authorized without
  pretending it covers an unavailable combined journey. Five initial runs on
  one head stalled on the catalogue gap; final E2E run 39471745443 passed, but
  approval explicitly waived the missing journey. Decision changed: separate
  supported execution from coverage disposition rather than blocking both.
- Pruned: removed the duplicate selective E2E bullet and the generic pure-function
  testing bullet that permitted untested integration paths. Shared boundary
  verification already owns the latter; a unit test is not integration proof.
- Logged only: pending-run hand-backs and the five-round cap need engine
  continuation changes. Archived prompts explicitly prohibited agent polling;
  stronger library exhortations would not repair that control-plane behavior.
- Rejected: another generic batching, rerun, or context-budget rule. Existing
  guidance already requires batching, bounded retries and stage-specific reads;
  no carried failures or pushes during reporting were recorded. The changed-
  evidence Advisor rerun raised different claims, not a proven deterministic
  repeat. Do not turn a reviewer model's false positive into a product rule.
- Logged only: engine RFR at 18:30 preceded the 22:57 maintainer waiver despite
  the failed Advisor gate and paused CodeRabbit. Terminal checks alone did not
  establish complete review evidence. Preserve this distinction in Goal receipts.


## 2026-10-25: recovery sequences, committed parity and scenario prerequisites

Source: https://github.com/NVIDIA/NemoClaw/pull/13651
Classification: verified repairs; prerequisite mismatch also recorded in the archived environment finding for https://github.com/NVIDIA/NemoClaw/pull/13582.

- Merged into existing validation rules: keyless retained-provider recovery now includes restart and the next credential mutation, for existing and new slots. Three hosted failures required separate repairs; this sequence exposes their common lifecycle boundary before dispatch.
- Merged into the parity rule: attest to the final committed base/candidate SHAs. A working-tree pass preceded a failing committed candidate; any later commit invalidates that evidence.
- Merged into workflow/config correctness: check runtime, network, architecture and credential-profile prerequisites before dispatch. The public-provider scenario returned HTTP 401 under the internal credential profile and passed after moving to the compatible suite.
- Pruned: removed the obsolete E2E shell-command/coverage-map inventory, whose owning repository guidance supplies current commands, and replaced the unrelated package-publication example. Existing paused-review guidance remains unchanged.

## 2026-10-31: failure diagnostics through callers and independent streams

Source: https://github.com/NVIDIA/NemoClaw/pull/14045 (caller regressions in `b5fec58`; bounded log polling in `11c9182`). Classification: verified repairs.

- Merged into external-process validation: valid caller state must reach the changed diagnostic path and expose output before cleanup; helper-only coverage missed it. Exercise stdout/stderr interleavings and search bounded stored records for the condition; the last record need not be the warning.
- Pruned the duplicate external-CLI contract bullet. The consolidated rule keeps real argument acceptance checks and changes the next validation choice from an argv mock or final-record assertion to caller and stream evidence. Net change in `validation-by-area.md`: one line removed.

## 2026-11-03: conditional setup and selection guidance

Sources: https://github.com/NVIDIA/NemoClaw/pull/13444 and https://github.com/NVIDIA/NemoClaw/pull/13582. Classification: recurring pattern.

- Observation: existing-PR repair repeatedly loaded duplicated checkout setup and new-issue recipes; both outcome scans identified the same context cost.
- Merged into adapter routing: load the upstream stage owner only when setup, selection or new implementation is needed. Preserve Starfighter's priority lanes, queue and collision gates, authority boundaries and worktree isolation.
- Pruned: replaced copied remote, signing, stash, sync and selection procedures, including the unconditional new-branch sequence. Next action: selected PR repair enters §8 directly and loads setup only for an actual readiness problem.
