---
name: leaflet
description: Evidence-backed contribution workflow for Leaflet. Use for issue selection, implementation, validation, PR maintenance, and queue replenishment in Leaflet/Leaflet.
---

# Leaflet Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/Leaflet/Leaflet
Bootstrap snapshot: `3bb9f2bbf897fcfee54c8b1d9bba804297ae7fe4` (2026-09-09)

Read [the shared contribution protocol](../../references/contribution-quality.md),
and [the queue policy](references/queue-policy.md) before selecting or changing an
issue. Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence. Add durable outcome evidence to
[the learning log](references/learning-log.md).
Leaflet `repair` (and legacy `sweep`) maintains existing PRs only; `launch`
also fills eligible slots. Use the shared
[PR Repair output contract](../../references/sweep-output-contract.md).

## Readiness matrix categories

Use these ordered categories, derived from the
[CI workflow](https://github.com/Leaflet/Leaflet/blob/main/.github/workflows/main.yml)
at `3bb9f2bbf897fcfee54c8b1d9bba804297ae7fe4`; refresh when the workflow changes:

| Category | Checks included |
| --- | --- |
| Documentation build | `build-docs`: Jekyll strict-front-matter build |
| Lint | `lint`: npm run lint |
| Bundle size | `bundlemon`: build and bundle-size check on canonical repository |
| SSR | `test-ssr`: build, Node and Deno smoke tests |
| Browser tests | `test`: Chromium, Firefox, retina Chromium, Windows Chromium, macOS WebKit; each with normal and touch mode |
| Manual input testing | Actual browsers with mice and touchscreens for pointer/input fixes; N/A otherwise |

Release-only `publish-artifacts` and `publish-npm` are not PR checks. Distinguish
workflow-defined checks from branch-protection requirements when those are
unavailable. Append the shared status tail. Leaflet has no documented RFR/RFM
labels in this adapter: report open/non-draft review availability for RFR, and
use live required-review and CI state for RFM without implying merge authority.

## Contribution contract

- Work from a topic branch based on upstream `main`. Never develop on a fork's
  `main` branch. Keep commits narrow and use imperative commit subjects.
- Screen every candidate against the issue discussion, linked development, open
  PRs, and recent merged PRs. Leaflet has many old issues whose requested work
  is already fixed, superseded, or under active review.
- Make the smallest related change. Do not mix import cleanup, declaration
  rewrites, formatting churn, or speculative refactors into a bug fix.
- Use tabs for indentation and spaces only for alignment. Preserve modern ESM
  imports, current `const`/`let` usage, and existing public API conventions.
- Put source changes under `src/` and browser regressions in the matching
  `spec/suites/` area. Do not edit generated `dist/` output or
  `docs/reference.html` in a contribution.
- Treat source comments as API documentation. Run `npm run docs` when a public
  API comment changes, but do not commit the generated reference HTML.
- Report security vulnerabilities privately as directed by `SECURITY.md`.
- No repository DCO, CLA, or commit-signing requirement was found in the
  contributor docs or workflows at this snapshot. The shared Pulsar workflow
  still requires signed, signed-off commits when the local identity supports it.

## Architecture map

- `src/Leaflet.js` is the public ESM export surface. It joins control, core, DOM,
  geometry, geographic, layer, and map modules.
- `src/map/Map.js` owns the map lifecycle and coordinates handlers, layers,
  panes, view state, and events. Optional interactions live under
  `src/map/handler/`.
- Layers implement map add/remove lifecycle hooks; controls implement control
  add/remove hooks. Event behavior is rooted in `src/core/Events.js` and DOM
  normalization in `src/dom/DomEvent.js`.
- `src/geo/` and `src/geometry/` own projections, CRS behavior, coordinates,
  points, bounds, and transformations. `src/layer/vector/` renders through SVG
  or Canvas backends.
- Rollup builds ESM and UMD distributions and copies source-owned static assets.
  Leafdoc consumes source comments for API docs. Browser tests mirror source
  domains under `spec/suites/`.

## Toolchain and verification

- Use Node 24, the CI runtime, with the committed npm lockfile: `npm ci`.
- Focused browser regression:
  `npx vitest --run --project=chromium <spec-file>`.
- Broad browser suite: `npx vitest --run --project=chromium`. CI also covers
  Firefox, Chromium retina, Windows Chromium, macOS WebKit, and touch mode.
- For pointer-event or input-device behavior, automated browser suites are not
  a substitute for manual testing on actual browser engines with both mouse and
  touchscreen hardware. Before presenting such a PR as ready, record that
  manual matrix or disclose the gap and defer to the maintainer on whether to
  close or hold the contribution.
- For a new contributor's fork PR, do not infer green CI from an empty PR check
  rollup. Inspect the matching Actions run by head SHA. A completed
  `action_required` run whose checks page says `Workflow runs completed with no
  jobs` is an external workflow gate, not a test failure or a passing run.
- Required static and build checks: `npm run lint` and `npm run build`.
- SSR smoke check: `node ./spec/ssr/ssr_node.js` after building.
- Documentation changes may also need `npm run docs`; site changes use the Ruby
  version in `docs/.ruby-version`, `bundle install`, and `npm run serve`.
- Baseline at the snapshot passed lint (nine existing CSS `no-important`
  warnings), build (five existing circular-dependency warnings), Node SSR, and
  Chromium (47 files passed, one skipped; 1084 tests passed, 14 skipped).

## Review expectations

- Explain the current failure, the root cause, and why the patch is minimal.
- Include a focused browser regression for behavioral fixes and list exact
  validation commands in the PR body.
- Investigate reviewer concerns against current code rather than defending the
  first implementation. Performance-sensitive asset or renderer work needs
  measurement.
- Never describe a browser API as deprecated from a documentation banner alone;
  verify the governing specification and actual compatibility impact.
- Avoid generic or AI-styled drive-by language. GitHub prose must not contain an
  em dash.

## Queue operation

- Maintain owned open PRs before taking new work.
- Target five healthy open contributions unless live repository policy or the
  user sets a lower cap. Launch only with independently validated, non-overlapping
  work; record evidence-backed blockers instead of manufacturing quota work.
- Publish independently validated, non-overlapping Leaflet PRs until the lower
  of the configured target and live contributor maximum is reached. Do not add
  a time-based publication throttle or wait for an earlier PR's CI or review.
- Check the live authored open queue and contributor maximum immediately before
  each publication; a stale count can exceed the project limit.
- Compare every prospective title and body with recent authored Leaflet PRs.
  Repeated paragraph order or interchangeable sentence scaffolding is a stop
  signal. Write from the distinct failure, root cause, owning change, preserved
  behavior, focused regression, and risk; do not use cosmetic paraphrasing to
  make a shared template look different.
- Refresh issue and PR state immediately before implementation and again before
  push or PR creation.

## Trigger phrases

- setup leaflet
- contribute to leaflet
- repair leaflet
- fill leaflet
- train leaflet
- status leaflet
- fill leaflet
