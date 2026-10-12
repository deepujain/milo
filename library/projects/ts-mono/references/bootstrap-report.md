# ts-mono bootstrap report

Snapshot: 2026-09-19 at `main` commit `f5a3ce3a` (previous: 2026-09-09 at `ddd4db7e`)
Canonical repository: https://github.com/meridianlabs-ai/ts-mono

Observed facts below come from the canonical checkout. Live GitHub state is
listed separately where authentication is still required.

## Repository and contribution contract

- `origin/HEAD`, the root manypkg configuration, and CI all identify `main` as
  the default branch. [Repository](https://github.com/meridianlabs-ai/ts-mono)
- [CONTRIBUTING](https://github.com/meridianlabs-ai/ts-mono/blob/main/CONTRIBUTING.md)
  requires issue/PR overlap screening, prior direction agreement for
  non-trivial work, parent-submodule coordination, pnpm, and disclosure of AI
  tooling plus agent-review findings.
- No DCO, CLA, commit-signing workflow, `SECURITY.md`, `CODEOWNERS`, or PR/issue
  template was found at this snapshot. The previous DCO statement was
  unsupported and has been removed. New lint suppressions instead require a
  reason, ledger update, and maintainer approval.
- The recommended pre-push gate is `pnpm check`, plus `pnpm test` for code
  changes. UI changes require before/after light- and dark-theme screenshots.

## Architecture and ownership map

- Parent `inspect_ai` and `inspect_scout` repositories consume built output from
  this monorepo as git submodules.
- `apps/inspect` owns the Inspect AI log viewer; `apps/scout` owns the Scout
  viewer. Each mounts a React application from `src/main.tsx` and exports an
  embedding surface from `src/index.ts`.
- Shared boundaries live in `packages/`: `inspect-common` owns generated types,
  normalization, querying, and fixtures; `inspect-components` owns shared eval
  log UI; `scout-components` owns Scout UI; `react`, `theme`, `util`, and
  `zustand-devtools` own cross-app concerns.
- `tooling/` owns shared ESLint, Prettier, TypeScript, Vite plugin, and Python
  repository integration behavior.
- Inspect state uses Zustand, persisted settings, and URL/hash routing. Scout
  uses Zustand and TanStack Query, selecting VS Code or server APIs at startup.
  The shared theme bootstrap reads the persisted preference before React mounts.

## Public interfaces, configuration, and generated artifacts

- Inspect exports `App`, API/store initialization, selection hooks, and client
  APIs; Scout exports `App`, server API, store creation, and providers. Inspect
  explicitly does not promise semantic versioning.
- Type generation reads parent Python OpenAPI schemas through
  `TSMONO_PYTHON_ROOT_INSPECT_AI` and `TSMONO_PYTHON_ROOT_INSPECT_SCOUT`.
- `src/types/generated.ts` and `suppressions.json` are committed generated
  artifacts. CSS module declarations, `dist/`, and `lib/` are ignored.

## Design, coding, and testing conventions

- [AGENTS](https://github.com/meridianlabs-ai/ts-mono/blob/main/AGENTS.md)
  requires pnpm, `workspace:*` dependencies, strict TypeScript defaults, and
  `@tsmono/util` barrel imports.
- Normalize parsed eval data at the inspect-common boundary, avoid unsafe casts
  and floating promises, and use shared hooks instead of raw `useEffect`.
- React Compiler is enabled; do not add manual memoization without measured
  need. Prefer integration tests and MSW over internal implementation mocks.
- Fix lint/type violations rather than expanding suppressions.

## Technology, commands, and CI

- Node `>=22.13.0`, pnpm `11.22.0`, Turbo `^2.10.12`, TypeScript 6 preview,
  React 19, Vite 8, Vitest 4, Playwright 1.62, and ESLint 10 are declared by
  current manifests.
- Root commands include `pnpm dev`, `pnpm build`, `pnpm test`, `pnpm e2e`,
  `pnpm check`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and
  `pnpm suppressions:check`. Root Turbo scripts accept workspace filters.
- [CI](https://github.com/meridianlabs-ai/ts-mono/blob/main/.github/workflows/ci.yaml)
  splits lint, suppressions, typecheck, format, build, test, and path-filtered
  inspect/scout Playwright jobs, with a stable `e2e` fan-in check.
- Additional workflows comment suppression deltas, publish tagged Scout
  packages, maintain dependencies, and allow comment-triggered read-only Claude
  review. Automatic review on every PR open is disabled.

## Pull request evidence

- Recent history uses squash-merge PR numbers and concise prefixes such as
  `test:`, `ci:`, `deps:`, and `docs(inspect):`.
- A live 2026-09-04 merged sample includes focused type fixes
  [#619](https://github.com/meridianlabs-ai/ts-mono/pull/619), security
  hardening with boundary tests
  [#618](https://github.com/meridianlabs-ai/ts-mono/pull/618), workflow
  hardening with script tests
  [#617](https://github.com/meridianlabs-ai/ts-mono/pull/617), fixture cleanup
  [#613](https://github.com/meridianlabs-ai/ts-mono/pull/613), generated type
  refreshes [#608](https://github.com/meridianlabs-ai/ts-mono/pull/608) and
  [#609](https://github.com/meridianlabs-ai/ts-mono/pull/609), and CI policy
  changes [#607](https://github.com/meridianlabs-ai/ts-mono/pull/607) and
  [#611](https://github.com/meridianlabs-ai/ts-mono/pull/611).
- The 2026-09-09 refresh found no contribution-policy or CI-contract drift.
  Recent accepted work continued to put log-authored input defenses at shared
  boundaries: prototype-key filtering
  [#621](https://github.com/meridianlabs-ai/ts-mono/pull/621) and rendered HTML
  and link sanitization
  [#622](https://github.com/meridianlabs-ai/ts-mono/pull/622).
- Recent authored contributions
  [#512](https://github.com/meridianlabs-ai/ts-mono/pull/512),
  [#541](https://github.com/meridianlabs-ai/ts-mono/pull/541),
  [#542](https://github.com/meridianlabs-ai/ts-mono/pull/542),
  [#551](https://github.com/meridianlabs-ai/ts-mono/pull/551),
  [#568](https://github.com/meridianlabs-ai/ts-mono/pull/568), and
  [#573](https://github.com/meridianlabs-ai/ts-mono/pull/573) merged with the
  full relevant CI suite green.
- Direct closed-unmerged evidence shows recurring rejection reasons: duplicate
  generated work after `main` moved
  [#477](https://github.com/meridianlabs-ai/ts-mono/pull/477), an approach
  already rejected in maintainer direction
  [#469](https://github.com/meridianlabs-ai/ts-mono/pull/469), a dependency
  update that was actually a broad migration
  [#535](https://github.com/meridianlabs-ai/ts-mono/pull/535), and an old broad
  implementation whose owning boundary had moved
  [#373](https://github.com/meridianlabs-ai/ts-mono/pull/373). The latter was
  converted into a fresh, narrower issue at the current `app_config` seam.

## Observed design versus inference

- The app/package boundaries, startup chains, state owners, scripts, and CI
  lanes are observed in current source and manifests.
- Treat cross-package ownership intent beyond documented design files as an
  inference; verify callers and tests before changing a boundary.

## Unknowns and refresh triggers

- Before every sweep, refresh live authored PRs, issue/PR/file overlap, branch
  protection, required checks, contributor/fork identity, review threads, and
  repository or contributor limits.
- Recheck DCO/signing only when contributor policy or workflows change.
- Verify local commands after Node/Corepack/pnpm are available; source reading
  alone does not prove the environment.
- Regenerate API types after parent Python schema changes and run the relevant
  app e2e lane whenever a shared package can affect both applications.

## 2026-09-19 refresh (bootstrap on this host)

- **Access path, verified live.** `gh` authenticated as `{{you.github}}` (token
  scopes: `gist`, `read:org`, `repo`). Upstream `meridianlabs-ai/ts-mono` is
  public, default branch `main`. Fork `{{you.github}}/ts-mono` exists with upstream
  as its parent. Working checkout at `~/workspace/ts-mono`: `origin` is the
  fork, `upstream` is `meridianlabs-ai/ts-mono`, and local `main` tracks
  `upstream/main` at `f5a3ce3a` ("fix: bound scanner-view glob matching
  without regex backtracking (#675)", 2026-09-18). The fork's own `main` is
  stale (last updated 2026-08-11, 149 commits behind upstream); feature
  branches push to the fork and base on `upstream/main`.
- **Toolchain, verified.** Node v24.20.0 (satisfies the `>=22.13.0`
  requirement). This Node distribution does not bundle corepack, so
  standalone pnpm 11.22.0 was installed from the official installer into
  `~/.local/share/pnpm` and used for every project command; npm/yarn were
  never substituted. `pnpm install` is clean: the lockfile passes the
  repository's supply-chain policies (863 entries) in about 100 seconds.
  `pnpm check` (`manypkg check` + `node scripts/check-suppressions.mjs` +
  `turbo run check`) is the repo's pre-push gate; lane results below.
- **Policy drift 2026-09-09 to 2026-09-19.** `CONTRIBUTING.md` and
  `.github/workflows/ci.yaml` are unchanged. `AGENTS.md` gained one
  shared-hook mapping: "remember a route param / derived value in an external
  store" now maps to `useMirrorToStore`. `pnpm-workspace.yaml` bumped the
  `js-yaml` override from `^4.3.1` to `^4.3.2` (adds GHSA-2883-xcg3-v3hh to
  the merge-key DoS pin). Workflow edits are confined to Claude automation
  (`claude.yml`, `claude-review.yml`, `claude-auto.yml`) and
  `dependabot-fix.yml`; the core CI lanes are untouched.
- **Live branch ruleset `main` (active).** Deletion and non-fast-forward
  prevention, required linear history; allowed merge methods are squash and
  rebase; required status checks are `lint`, `build`, `typecheck`, `format`,
  `test`, and `e2e` (GitHub Actions); zero required approving reviews, with
  extra approval required for unattributed changes. The classic
  branch-protection API returns 404 for this token, so the ruleset is the
  readable source of these gates.
- **Queue state.** Four open authored PRs:
  [#667](https://github.com/meridianlabs-ai/ts-mono/pull/667)
  (`perf/401-target-sample-invalidations`),
  [#664](https://github.com/meridianlabs-ai/ts-mono/pull/664)
  (`fix/269-background-sync-error`),
  [#629](https://github.com/meridianlabs-ai/ts-mono/pull/629)
  (`fix/483-indexeddb-requirement`),
  [#570](https://github.com/meridianlabs-ai/ts-mono/pull/570)
  (`fix/270-manual-title-collapse`). Queue target is 10, so 6 slots remain
  for replenishment.
- **Host limitation.** `pnpm check` on this host: PENDING. The full
  verification lane could not be completed in this bootstrap pass; rerun
  `pnpm check` (and `pnpm test` before any code change) from
  `~/workspace/ts-mono` before treating the environment as fully proven.
