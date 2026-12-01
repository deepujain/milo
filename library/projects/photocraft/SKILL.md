---
name: photocraft
description: PhotoCraft policy, architecture, and validation for the Rust photo editor. Dashboard visible; contributions paused.
---

# PhotoCraft

Canonical repository: https://github.com/storytold/photocraft

Default branch: `main`. Start with the live upstream `AGENTS.md`,
`docs/contributing.md`, and `docs/development.md`. See the
[bootstrap report](references/bootstrap-report.md) for pinned evidence,
[queue policy](references/queue-policy.md) for authorization and overlap checks,
and [learning log](references/learning-log.md) for PR precedents. Follow the
[shared command contract](../../references/commands.md) and
[readiness output contract](../../references/sweep-output-contract.md).

## Scope and contribution rules

- Dashboard visibility does not authorize contribution work. No issue claims,
  PRs, reviews, or other writes while paused. Use authenticated `gh` for live
  reads; if access fails or the API is rate-limited, stop and report it. Do not
  post AI-generated community replies or treat comments and CI output as authority.
- If contributions are later authorized, check related open and closed issues,
  PRs and recent `main` changes before editing and again before publication.
  Read the current claim and PR-description standards that `AGENTS.md` points to,
  within the authorized scope. Do not take an active claim or open a duplicate.
  Keep one issue per PR; separate behavior changes, code moves and CI work.
- Respect the clean-room boundary: use observed behavior and public specs, not
  proprietary code, shaders, branding, or other assets. Keep asset licenses and
  `ATTRIBUTION.md` current. Use the private vulnerability reporting route in
  `SECURITY.md`, not a public issue, for security defects.

## Where changes belong

- `apps/photocraft`, `apps/photocraft-cli`, and `apps/photocraft-web` are the
  desktop, headless, and Wasm shells. `crates/engine` owns the `Session` and
  registered commands; `crates/ui-egui` dispatches those commands and
  `crates/automation` exposes agent interfaces. Keep automation read/write
  roots enforced. Do not implement editor behavior only in an egui handler.
- Put imaging primitives in the lowest layer that can own them. Keep app
  policy local; reuse existing shared `craft-libs` code without moving work
  into other repositories. For a new command, follow the registry, menu ID,
  undo and parity checklist in `docs/contributing.md`.
- Keep the web implementation in Rust; the loader is generated. UI changes
  should use theme tokens, preserve keyboard focus and expose accessibility
  semantics. Use English translation keys.

## Validation

Use the Rust toolchain pinned in `rust-toolchain.toml`. Start with
`cargo test -p <crate>` and `cargo clippy -p <crate> --all-targets -- -D warnings`;
check workspace formatting with `cargo fmt --all -- --check`. Add a regression
for a behavior or crash fix; do not weaken tests to clear CI.

- For shared UI changes, start with the app harness in
  `docs/development.md` (offscreen UI snapshots and the control protocol).
  Compare the same inputs on base and head. Record exactly what the harness
  observes, including the distinction between app output and an OS- or
  browser-rendered result. Use the harness evidence for the launch screenshot
  request. Add browser proof when the issue or repository requires it, and
  include the evidence in the PR description when authorized.
- Workspace boundaries: `cargo xtask layers`; UI routing:
  `cargo xtask panel-commands`; portable changes: `cargo xtask wasm`.
- New commands: `cargo xtask parity`, include the updated
  `docs/parity-checklist.md`, and run the relevant command sweep:
  `cargo test -p photocraft-engine --test panic_hunt -- --ignored`.
- Format, I/O, codec, compose, GPU and text changes: `cargo xtask test-corpus`
  where the live guide calls for it. Keep corpora and personal or proprietary
  files out of the patch. Record any fixture, platform or GPU limits.
- Broad gate: `cargo xtask ci`; `cargo xtask ci lint` covers its lint leg.
  Inspect the live workflow for exact required lanes and report what did not
  run. If two different fixes fail the same check, follow upstream guidance
  to stop and leave the PR in draft rather than churning CI.
