# Switchyard queue policy

Configured default target/cap: 5. Upstream numeric cap: unknown as of 2026-09-22.
Plain sweep repairs existing PRs only. Replenishment requires explicit command
scope, live policy refresh, issue agreement when required, and overlap checks.

Before filling a slot, apply the adapter's candidate overlap gate twice: before
implementation and immediately before opening the PR. A covering PR awaiting
review, CI authorization, conflict repair or release is not an available slot.
Keep a candidate receipt with the issue, search evidence, covering PRs, and any
maintainer-authorized non-overlapping scope. Queue targets never override this gate.
