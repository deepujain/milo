# REA contribution queue policy

Target healthy open contributions: 5
Repository or contributor maximum: unknown; no numeric cap found in the inspected public contribution documents
Configured by: Starfighter default in references/contribution-queues.md, not a user-selected target
Refresh trigger: before every Launch/Train run and immediately before publication; when upstream policy changes

Snapshot: 2026-10-12. Use the lower of this default and any live upstream cap.
Bootstrap starts no contributions and creates no schedule. The bootstrap run
permits local preparation only; publication-dependent steps are blocked by its
explicit no-external-writes scope. Future commands need their own authorization.
