# REA bootstrap report

Snapshot: 2026-10-12, [`79156e5bed1d72b83ade0483246f457b337b7e59`](https://github.com/morluto/rea/commit/79156e5bed1d72b83ade0483246f457b337b7e59)
Canonical repository: https://github.com/morluto/rea
Public GitHub repository; active, not archived; default branch `main`; MIT
project license plus bundled third-party notices. Source package version: 6.4.0.
This describes source, not the latest published release.

## Scope and access evidence

Authenticated `gh` as `{{you.github}}` read repository metadata, the main commit,
a source tarball, recent open issue/PR state, 100 recently updated closed PRs,
and selected PR bodies/files/reviews/comments. All GitHub reads used `gh`.
Source was extracted under this workspace's ignored `.starfighter/tmp/rea-bootstrap/`.
No other checkout was modified. No connector, fork, push, comment, review,
PR publication, merge, auto-merge, schedule or credential change occurred.
Write authority, HTTPS/SSH push transport and branch protection were not probed.
Publication-dependent work is blocked by the user's explicit local-only scope,
not an observed access denial. Bootstrap starts no contribution.

## Observed contribution contract

[CONTRIBUTING.md](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/CONTRIBUTING.md)
accepts focused useful changes and requires large contract/architecture changes
to explain intended scope with an issue or discussion. Keep related corrections
together. Cosmetic-only suggestions belong in an issue; incorrect user instructions
can justify standalone fixes.
[AGENTS.md](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/AGENTS.md)
requires Conventional Commits/PR titles, breaking markers and migration notes,
evidence provenance, ownership-aware cleanup and truthful verification.
[PR template](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/.github/pull_request_template.md)
asks for the trigger, semantic owner, public contracts, lifecycle/authority,
generated metadata, regressions, validation, compatibility and proof gaps.

No mandatory CLA, DCO, signing rule or numeric per-author cap was found in those
documents and CI. No dedicated governance/code-of-conduct file appeared in the
source inventory. Absence is not a permission grant; recheck live gates.
[SECURITY.md](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/SECURITY.md)
requires private GitHub vulnerability reports and excludes credentials, proprietary
binaries and provider projects from public issues.

## Architecture and ownership map

[Architecture map](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/docs/architecture.mermaid),
[CLI entrypoint](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/src/cli.ts),
and [MCP entrypoint](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/src/main.ts)
establish these source-derived boundaries:

- `scripts/rea.mjs` chooses one-shot CLI or MCP stdio. CLI commands acquire/close
  their sessions; MCP owns a process-lifetime session and shutdown handlers.
- `src/composition/` creates fresh typed providers without acquiring targets or
  starting engines. Optional providers load independently.
- `src/application/` owns shared workflows. BinarySession, SessionProviderRouter
  and AnalysisProviderRegistry own selection and session/target identity.
- Domain semantics and contracts are inward dependencies. Provider-specific
  protocols stay in provider directories and `bridge/`; CLI/MCP adapters translate
  inputs/results rather than redefining analysis semantics.
- `src/artifacts/` owns inventory/readers. Application JavaScript reconstruction
  consumes artifacts; browser/CDP and Inspector retain capture identities. Managed,
  Android, firmware and native adapters own their respective boundaries.
- Investigation records/EvidenceLedger preserve provenance/unknowns. Session
  records and analysis snapshot cache own retained state.
- `src/config/` validates configuration. `src/process/` supervises owned children,
  private roots, deadlines and cleanup. Windows controls split between TypeScript
  adapters and `native/windows/src/`.

The map and entrypoints were inspected. Complete provider internals and runtime
lifecycle were not executed; this map does not prove engine correctness.

## Design, coding, and testing conventions

Guidelines require one semantic owner, format-aware producer parsing, `Result`
and tagged errors at unknown-input boundaries, explicit partial/unknown outcomes,
and preserved caller choices/identity. Directly related ownership cleanup belongs
with a bug fix. Diagnostics use stderr; results/protocol use stdout.
[Tool design](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/docs/tool-design.md)
and [testing](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/docs/testing.md)
are owning references for future work; their requirements are linked from the
contributor guide. Prefer public workflows and production-boundary tests;
preserve malformed-input, cancellation, cleanup, permissions, capacity and identity
coverage. Tests use exact-path awaited cleanup; never glob-clean shared temporary files.

## Technology and toolchain map

[package.json](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/package.json)
and [.nvmrc](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/.nvmrc)
pin development Node 24.18.0/npm 11.16.0. Published Node engines are
`^22.19.0 || ^24.11.0 || >=26.0.0`; wider runtime support does not replace the
pin. TypeScript ESM uses npm/package-lock, Turbo 2.11.7, Vitest 5.0.3,
Oxlint/Oxfmt, Knip and VitePress. Source-derived commands:

- `npm ci`; source `test:local` or artifact-preparing `test:focused`.
- `check:fast` for cached typecheck/lint; pre-review `check` adds formatting,
  unused-code, metadata and architecture guards; `check:pr` is optional full local proof.
- `docs:check` for contracts/generated metadata; `verify:test-discovery` after
  test moves; module boundaries are included in lint.
- `verify:package` plus `npm pack --dry-run` for setup/distribution; matching
  real-provider workflows for provider changes.
- `build:cached`/`build` compile runtime and skill; `metadata:generate` follows
  version/lockfile/managed-skill changes. Authored skill source is
  `.agents/skills/reverse-engineer-anything/`. Generated catalogs, conformance JSON,
  `skills/` and binaries stay ignored; tracked reviewed metadata stays fresh.

[CI](https://github.com/morluto/rea/blob/79156e5bed1d72b83ade0483246f457b337b7e59/.github/workflows/ci.yml)
classifies changes and selects title, static, build, sharded tests/coverage,
conformance, package/native/platform, docs, workflow and capability lanes.
`CI required` verifies all selected jobs via `scripts/ci/required.mjs`.
The adapter preserves ordered categories. Separate real Hopper/Ghidra workflows
and prerequisites are not interchangeable with deterministic tests.

## Merged PR patterns

- [#2069](https://github.com/morluto/rea/pull/2069), merged 2026-10-12: exact binary
  signature comparisons changed both consumers, with filesystem malformed-input
  and valid-control regressions. Body records base failure, focused/static/docs
  validation, and excludes full decoder/engine proof.
- [#2074](https://github.com/morluto/rea/pull/2074), merged 2026-10-12: URL identity
  correction includes a domain matrix and persisted export test. Body records
  bytes/manifest and missing live-browser/full-suite coverage.

Both samples follow the template and have Codex activity summaries. Their bodies
report validation; bootstrap did not rerun it. They support owner fixes with
realistic regressions and explicit proof gaps, not universal review cadence or
mandatory automated approval.

## Closed-unmerged PR patterns

- [#2085 author closure](https://github.com/morluto/rea/pull/2085#issuecomment-6119520529)
  explicitly identifies duplicate #2018 wildcard resolution.
- [#2054 collaborator closure](https://github.com/morluto/rea/pull/2054#issuecomment-6119416290)
  identifies equivalent main commit `4573e8cf3`.

These explain duplication/supersession, not style, testing or AI-policy rejection.
No closure reason is inferred from status alone.

## Current overlap and queue

A bounded recent-open snapshot included JavaScript resolution/recovery/graphs
(#2094, #2093, #2092, #2081, #2077), browser URL identity (#2091), provider warm-up
(#2086), image-base reporting (#2083) and iNES inventory (#2087). This warns of
active areas; it is not an exhaustive availability screen. No candidate was selected.
Issue bodies/comments and broad duplicate searches remain required before selection.
No per-author count is claimed from a paginated recent sample.
Starfighter's default target/cap is 5 under the shared queue policy, not a user-selected
target or publication authorization. Live upstream numeric cap is unknown.

## Environment proof and limitations

Host reports Node v26.8.1/npm 11.19.0, different from development pins. The source
archive has no installed dependencies or built runtime. `node --check scripts/rea.mjs`
passed, proving dispatcher syntax only. No dependency installation, source tests,
build, package E2E or real-provider execution was attempted for this adapter-only task.
The changed boundary is Starfighter project and skill discovery, verified separately.
Do not label REA contribution-ready on this host until its pinned environment
and relevant validation lanes run for an actual contribution.

## Rules adopted and refresh triggers

Persist producer ownership, provenance/uncertainty, shared CLI/MCP workflows,
conventional titles/template scope, selected checks, generated ownership and
screening recent closed PRs/current main. Refresh on branch, guide, template,
CI/classifier, toolchain, architecture or review-pattern changes. Unknown branch
protection, approval counts, cap, signing and publication transport must be
verified when relevant to a future authorized command.
