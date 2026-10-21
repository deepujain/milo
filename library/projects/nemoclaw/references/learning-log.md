# NemoClaw learning decisions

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
