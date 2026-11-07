# ClawHub project learning log

## 2026-11-06: isolated validation runner preflight

Source: https://github.com/openclaw/clawhub/pull/4132
Classification: verified repair
Observation: The October 30 validation log records vendored-test discovery, slow macOS bind mounts, AppleDouble files, missing Git history/`jq`, and temporary Node fixtures inheriting the repository's module scope. After runner repair, a Linux snapshot verified against all 2,270 tracked Git blobs passed `bun run ci:unit --maxWorkers=2`: 8,366 tests passed, five skipped, and coverage thresholds passed on `ac738e07`.
Recurrence: The November 3 fixtures broke under a forced CommonJS boundary. November 6 repeated temporary-module problems, lacked Go for a real scanner-source build, and used threads incompatible with `process.umask()` fixtures. That later local coverage attempt did not complete; the October recovery does not validate later heads.
Adopted rule: Before broad checks in a relocated or Linux runner, preflight required tools, neutral temporary module semantics, default forks, source identity, dependency/cache ownership and test discovery.
Next action: Validate the runner's subprocess fixtures before spending a full coverage cycle; use a verified tracked-source snapshot and container-local installs when macOS mounts interfere.
Pruned: Merged duplicate route/component and UI/badge validation bullets, and replaced generic isolated-runner advice in the flake bullet with the conditional preflight. The UI/static and behavior-proof requirements remain.
Scope: Project guidance only; no engine routing, PR repair or publication change.
