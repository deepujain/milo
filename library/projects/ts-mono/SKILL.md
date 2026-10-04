---
name: ts-mono
description: Repair existing ts-mono PRs. Cold vault by user decision; no new PRs, Launch, or Train until explicitly re-enabled.
---

# ts-mono Contribution Skill

## Cold vault: repair only

User decision, 2026-09-25: stop new ts-mono PRs. Apply the shared
[cold-vault contract](../../references/commands.md#cold-vault-repair-only).
Keep existing active PRs in `repair all` and `repair ts-mono`; exclude this
project from Launch and Train. The former target of 10 is inactive. Do not
discover issues, publish parked candidates, or create replacement PRs.
Repair existing PRs, record external blockers, then stop. The contribution
recipes below do not re-enable new work; that requires explicit user direction.

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/meridianlabs-ai/ts-mono

Read [the shared contribution protocol](../../references/contribution-quality.md)
before selecting an issue, changing code, or opening a contribution.
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.
Use [the project learning log](references/learning-log.md) with the shared
[continuous learning loop](../../references/continuous-learning.md) after PR
outcomes or periodic project scans.
Use [the queue policy](references/queue-policy.md) before a scheduled or manual
sweep and replenish run.
Every ts-mono Repair uses the shared
[sweep output contract](../../references/sweep-output-contract.md).

## Bootstrap status

Bootstrapped 2026-09-09 at `main` commit `ddd4db7e`; refreshed 2026-09-19 at
`main` commit `f5a3ce3a` with a live working checkout at `~/workspace/ts-mono`
(origin `deepujain/ts-mono`, upstream `meridianlabs-ai/ts-mono`).
Refresh live contribution policy, PR overlap, required checks, and fork state
before every sweep. See the bootstrap report for sources, inferences, and
remaining live-GitHub unknowns.

## Repository-specific contribution contract

- Canonical upstream is `meridianlabs-ai/ts-mono`; default branch is `main`.
  Confirm contributor identity, fork remote, branch protection, and required
  checks from live GitHub before publishing.
- No DCO, CLA, or cryptographic commit-signing requirement is stated in the
  repository. Do not confuse maintainer approval for new lint suppressions with
  DCO sign-off. Recheck policy before history changes.
- Search issues and PRs before coding. For non-trivial work, open an issue and
  agree direction first; coordinate changes that affect parent-repository
  submodule integration.
- Use Node `>=22.13.0`, Corepack, pnpm `11.22.0`, and root Turbo scripts. Never
  substitute npm or yarn.
- Before a push, run `pnpm check`; run `pnpm test` for code changes. Use
  `pnpm lint`, `pnpm typecheck`, `pnpm format:check`,
  `pnpm suppressions:check`, `pnpm build`, and the relevant `pnpm e2e` lane
  when the changed boundary requires them.
- During local multi-PR maintenance, run full `pnpm test` graphs serially
  across worktrees. One root Turbo graph still runs packages concurrently and
  can surface the current-main Scout `useColumnSizing.test.ts` hook timeout on
  a cold run. Rerun that exact file in isolation, then the affected branch
  alone; when both pass and contribution-owned tests have no failures, do not
  copy an unmerged fixture repair into an unrelated contribution.
- Scope commands through root scripts, for example
  `pnpm test --filter=@meridianlabs/log-viewer` or
  `pnpm dev --filter=scout`.
- Fix lint and type errors instead of suppressing them. Any necessary new
  suppression requires a reason, a `suppressions.json` update, and maintainer
  approval.
- Preserve strict TypeScript boundaries: normalize parsed eval data in
  `@tsmono/inspect-common/normalize`, use `@tsmono/util` barrel imports, use
  shared React hooks instead of raw `useEffect`, and avoid unsafe casts.
- For log-location trust work, keep authority classification at the current
  bootstrap seam: embedded config and the VS Code host may set locations,
  while URL parameters and hash routes only propose them on browser-direct
  backends. Reuse the shared browser-direct fetch policy and avoid adding a
  per-fetch grant registry or bespoke URL sanitizer unless a new accepted
  contract requires that extra machinery.
- For Scout server data, build keys through
  `apps/scout/src/app/server/queries.ts` `queryOptions` factories and typed
  invalidation tags. Give derivations that close over replaced table objects
  observer-scoped retention (`gcTime: 0`) and preserve parse-failure diagnostics.
- AG Grid is no longer a supported Scout path. Dataframe work uses TanStack
  Table and latest-state functional store updaters; keep hidden-column filters,
  toolbar focus, footer counts, and exports behaviorally aligned, and verify
  shared `VirtualList` changes against both apps.
- Regenerate and commit `src/types/generated.ts` when an upstream OpenAPI
  contract changes. Do not commit generated CSS module declarations, `dist/`,
  or `lib/`.
- For UI changes, include before/after screenshots in light and dark themes.
  Disclose AI tooling and summarize agent-review findings in the PR body.
- The stable CI lanes are lint, suppressions, typecheck, format, build, test,
  and the `e2e` fan-in. Shared-package changes can require both inspect and
  scout Playwright suites.

## Trigger phrases

- setup ts-mono
- contribute to ts-mono
- repair ts-mono
- fill ts-mono
- train ts-mono
- status ts-mono

## Readiness matrix categories

Report these ordered categories before the shared status tail, using current
`.github/workflows/ci.yaml` names as authority:

1. **Static checks**: `lint`, `suppressions`, `typecheck`, and `format`.
2. **Build and tests**: `build` and `test`.
3. **Browser checks**: `changes`, applicable `e2e (inspect)` and `e2e (scout)`,
   and the stable `e2e` fan-in. Report path-filtered lanes as N/A only when
   their workflow conditions exclude the PR.
4. **Contribution evidence**: suppression-delta `comment`, required visual
   before/after light/dark screenshots for themed UI changes, AI disclosure,
   and agent-review findings. Human approval remains in the shared review row.
