# PhotoCraft bootstrap report

Snapshot: 2026-11-22 UTC, `main` at
[`976919707a294f2a8d80f112988118d3485bf81a`](https://github.com/storytold/photocraft/commit/976919707a294f2a8d80f112988118d3485bf81a).
Canonical repository: https://github.com/storytold/photocraft

## Repository and contribution contract

- Public, not archived, with GitHub Issues enabled. The [README](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/README.md#license-and-credits)
  and [contribution guide](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/contributing.md)
  state MIT OR Apache-2.0 for code and distinguish separately licensed assets
  and restricted branding.
- The contributor account successfully read metadata, pinned sources, issues,
  and PRs with authenticated `gh`; GitHub reported `READ` on upstream. No
  connector, device login, credential changes, fork writes, Git push probes, or
  hosted check mutations were needed. Push transport and write permissions were
  not tested; publication is blocked by the run's local-only authorization.
- [Agent rules](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/AGENTS.md)
  document overlap checks, issue claims, narrow PR scope, accurate verification
  receipts, and review/CI etiquette. The pinned tree contains
  `docs/contributing.md` but no root `CONTRIBUTING.md`, PR/issue template paths,
  or `.github/pr-limits.json`. No numeric cap, CLA or DCO requirement was found
  in the inspected PhotoCraft policy. The shared standards referenced there
  and any branch rules were not independently verified; do not assume absence.
- [Security policy](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/SECURITY.md)
  uses private reporting and calls for minimized, redistributable test files.

## Architecture and ownership

| Boundary | Observed ownership |
| --- | --- |
| [Desktop entry point](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/apps/photocraft/src/main.rs) | Native egui/eframe startup, platform services, GPU startup and optional localhost control. |
| [CLI entry point](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/apps/photocraft-cli/src/main.rs) and [development guide](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/development.md#headless-cli) | Headless inspection, conversion, command dispatch, batch work and a distinct MCP entry point. |
| [Web shell](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/apps/photocraft-web/src/main.rs) | Wasm calls the Rust web runner; browser file dialogs/downloads differ from desktop I/O. A separate `photocraft-web-boot` app handles packaged Wasm startup. |
| [Engine](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/crates/engine/src/lib.rs) and [architecture](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/architecture.md) | The engine owns `Session`, command registration, and editor coordination. `ui-egui` and `automation` sit above it. Lower crates own geometry/color/raster, document data, operations and rendering, then I/O and plugins. |

The editor's native `.pcraft` storage and format conversion are described in the
[development guide](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/development.md#native-format-pcraft).
The [command checklist](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/contributing.md#adding-a-command)
connects menu IDs, registry metadata, dispatch, undo and generated parity docs.
**Inference for future work:** start a behavioral fix at the command or lower
layer that owns it; use a UI-only patch for presentation-only changes.

## Toolchain and validation sources

- [Cargo workspace](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/Cargo.toml):
  edition 2024, declared minimum Rust 1.95; shared Cargo Git dependencies are
  pinned. [Toolchain file](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/rust-toolchain.toml)
  pins Rust 1.100.0, `rustfmt`, Clippy and `wasm32-unknown-unknown`.
- [Build guide](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/docs/development.md#build-and-run)
  documents per-crate tests and native prerequisites, nextest and doctests,
  offscreen snapshots, and Trunk/Docker for browser builds. Native and GPU
  paths require platform-specific validation. The source docs also distinguish
  the no-HEIF variant, optional font input and pinned image corpora.
- [CI](https://github.com/storytold/photocraft/blob/976919707a294f2a8d80f112988118d3485bf81a/.github/workflows/ci.yml)
  calls a shared Linux gate and a conditional Windows gate. It splits lint,
  nextest archive shards (including a dedicated Linux GPU lane), and doctests;
  separate lanes cover no-HEIF I/O and web build/size. Consult the live workflow
  rather than treating every job as a required branch check.
- **Execution limit:** PhotoCraft build, runtime, and hosted lanes were not run.
  This bootstrap validates the Starfighter adapter and visibility only.

## PR precedent and overlap

Bounded comparison: five recent merged PRs and five closed-unmerged PRs,
selected from recent results. The sample is not a queue-cap or approval policy.

| Merged | Evidence |
| --- | --- |
| [#16389](https://github.com/storytold/photocraft/pull/16389), [#16387](https://github.com/storytold/photocraft/pull/16387) | Narrow UI label repair documented manual checks and added an options-bar regression; a separate test-only change checked Camera Raw exposure after native reopen. |
| [#16419](https://github.com/storytold/photocraft/pull/16419), [#16420](https://github.com/storytold/photocraft/pull/16420), [#16444](https://github.com/storytold/photocraft/pull/16444) | Legacy render/preview parity used engine and GPU tests; Bayer memory work was localized to `crates/raw`; another change delegated duplicated Camera Raw work to the shared implementation. |

| Closed unmerged | Evidence |
| --- | --- |
| [#16101](https://github.com/storytold/photocraft/pull/16101#issuecomment-7082474482) | Author confirmed equivalent work from #16025 was on `main`. |
| [#16139](https://github.com/storytold/photocraft/pull/16139) | PR body records a paired hosted trial with no cache-reuse gain; closed the experiment. |
| [#16429](https://github.com/storytold/photocraft/pull/16429#issuecomment-7082626280), [#16431](https://github.com/storytold/photocraft/pull/16431#issuecomment-7082625165) | Closing comments cite paused epic work. The #16429 thread also records a Windows lint failure; that alone does not explain closure. |
| [#16170](https://github.com/storytold/photocraft/pull/16170) | No explicit closure reason in the inspected body, comments and timeline; unknown. |

The open sample included [#16450](https://github.com/storytold/photocraft/pull/16450)
for an engine split and [#16443](https://github.com/storytold/photocraft/pull/16443)
for Camera Raw parity. These show overlap risk, not ownership or availability
of any issue. No candidate was selected or claimed. Recheck issue bodies and
comments, PRs and the affected paths on `main` before any future selection.

## Refresh triggers

Refresh the policy, toolchain, CI and overlap evidence when any changes or
before contributions resume. Verify the live author cap, branch/PR gates and
build requirements during the first authorized contribution. The Starfighter
registry intentionally has no active slot target for PhotoCraft.
