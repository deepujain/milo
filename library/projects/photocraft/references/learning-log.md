# PhotoCraft learning log

## 2026-12-01: Shared UI evidence

[Merged cursor fix](https://github.com/storytold/photocraft/pull/16987) · Verified repair.
Both browser builds stopped before drawing the canvas. The app harness showed
the emitted cursor bitmap and hotspot for the same hover cases on base and head.
Start with that harness for shared UI output and describe what it actually
observed. This replaces the generic visual-proof instruction.

## 2026-11-22 — Bootstrap precedent

- Recheck `main` immediately before publication: [#16101](https://github.com/storytold/photocraft/pull/16101#issuecomment-7082474482)
  was superseded by equivalent code already on `main`.
- For a visual or render regression, show the affected behavior rather than
  just a green gate: [#16389](https://github.com/storytold/photocraft/pull/16389)
  records specific UI interactions, and [#16419](https://github.com/storytold/photocraft/pull/16419)
  protects Camera Raw behavior with engine and GPU coverage.
