# ClawHub contribution lessons

Detailed lessons moved from the ClawHub adapter. Read the section that matches
the current phase; the adapter keeps the gates and commands every run needs.

## Closed-loop MR quality loop

Use this loop to write PRs that are more likely to pass bot review, CI, and maintainer scrutiny without repeated human intervention:

1. **Prove the issue shape before editing.** Identify the failing path, user-visible symptom, missing guard, or missing doc. If the issue is vague, reproduce with the narrowest command, test, UI route, Convex function, or CLI flow that turns it into a concrete failure.
2. **Match existing patterns.** Before adding logic, inspect nearby helpers/tests for naming, data-access style, TanStack route patterns, Convex indexes, CLI output shape, generated artifacts, and error handling. Prefer extending the local pattern over introducing a parallel one.
3. **Pre-answer reviewer questions.** Ask what Greptile, CodeRabbit, Aisle/security bots, and maintainers are likely to flag: stale generated route trees, missing negative tests, unsafe full-table scans, broad scope, spoofable metadata, missing artifact tests, unredacted secrets, or unvalidated publish/install flows. Fix those before opening or updating the PR.
4. **Test the bug, the non-bug, and the edge seam.** Add a regression for the reported failure, keep a happy-path assertion green, and cover one boundary/negative case when the fix changes branching, auth, publishing, upload safety, Convex access, search/filtering, or persistence.
5. **Self-review the diff before commit.** Run `git diff --check`, read the final diff as a reviewer, and remove accidental refactors, debug output, unrelated formatting, dead branches, and over-broad comments.
6. **Close the loop after push.** Re-read CI and bot comments on the current head. If feedback is actionable, fix it. If feedback is stale, verify current head and retrigger the least-invasive way. If the same intervention repeats, update the adapter.

## Merge-probability lessons from prior ClawHub PRs

Apply these lessons before declaring a PR ready:

- **Use merged-PR proof standards.** Recent accepted PRs pair a concise summary with exact validation, real behavior proof when behavior changes, and short review notes explaining accepted bot findings or known local caveats.
- **Closed as superseded can still mean accepted.** If maintainers land a cleaned or tightened version on `main`, treat the PR as substantively successful but study what they changed and fold that into the next PR.
- **Clear all P1 Greptile findings before maintainer review.** A P1 on security, redaction, scanner behavior, auth, or publish flow means the PR is not merge-ready even if local tests pass.
- **Treat P2 Greptile findings as merge-friction.** Add missing negative tests, screenshots for UI copy changes, no-token/no-auth cases, and edge-case guards before a maintainer has to do it.
- **Prefer exact maintainer wording in docs/product copy.** Avoid soft wording such as "currently" when documenting hard product boundaries unless the issue or maintainer explicitly frames the feature as temporary.
- **Make proof reviewer-friendly.** For UI/product changes, include visual proof, DOM/count checks, route names, and console-error notes. For backend/API/security changes, include exact endpoint behavior, malformed/negative cases, and docs/spec updates.
- **Use autoreview before asking humans.** Run repo-local autoreview when available, fix accepted/actionable findings, and mention either "clean" or the exact reason it could not complete.
- **Docs must name exact surfaces.** Avoid ambiguous phrases. Name the CLI command, API endpoint, route, or UI location; keep wording consistent across skills/plugins/packages/comments; do not promise reporting paths that are not documented or implemented.
- **For scanner/moderation changes, test both false-positive and bypass paths.** Cover legitimate examples, malicious/broad-access examples, placeholder examples, blank-token/no-token cases, and evidence redaction with repeated secrets.
- **For backfills and repair jobs, narrow the blast radius.** Prefer scanner-managed/manual-safe eligibility checks over broad table rewrites; explicitly skip removed/manual/non-scanner rows unless the issue proves they must be touched.
- **Avoid recurring review traps.** Do not expose internal IDs in public API responses unless schemas/docs require them; paginate or bound work beyond the first 100 rows; keep filter combinations independent; ensure helper names match enforced behavior; update stale nominations/state when scores regress to `pass`.

## Surface-specific implementation

- For UI changes, verify the route renders and capture screenshot/browser smoke evidence when practical. For visible label/badge/state changes, add component or route tests and record DOM counts or before/after notes for both light and dark mode when relevant.
- For upload, publish, import, auth, moderation, token, or security changes, prefer server-side authorization/state checks over client-declared names or modes. Add negative tests for spoofing or unauthorized paths when relevant.
- For public API or schema changes, update `docs/http-api.md`, copied package schemas, generated `packages/schema/dist` artifacts, and examples together. Do not add response fields that are absent from the public schema/docs.
- For generated Convex API/schema changes, run `bun run setup:worktree -- --quiet && bunx convex codegen` when needed and include whether it was a tracked no-op.

## Focused checks by change type

Start with the narrowest relevant validation for the changed area, then widen to the adapter's pre-PR checks.

When relocating temporary/cache state or preparing a Linux fallback, preflight before broad validation:

- Check the selected scripts' tools and CI's Node/Bun versions: Git, `jq`, and Go when scanner tests build binaries. Supply Git history when script tests inspect it.
- Use a short, neutral `TMPDIR` in owned scratch. Keep temporary Node fixtures outside the root package's module scope, or give the scratch directory an empty `{}` package boundary; forcing `commonjs` or `module` breaks mixed fixtures.
- Keep Vitest's default fork pool; threads cannot run fixtures that call `process.umask()`. Bound workers for runner capacity instead of changing pools for the full suite.
- If macOS mounts or metadata cause Linux failures, stream a tracked-source snapshot of the candidate Git tree into the container's native filesystem. Verify files against Git blob hashes and exclude AppleDouble `._*` files; retain any Git history needed by tests.
- Install Linux dependencies inside the container. Keep its caches there and host tools/caches in ignored paths excluded by Vitest, such as `.artifacts/`; inspect test discovery before coverage so vendored tests cannot enter the suite.
- Prove the affected subprocess/module fixtures first, then run the same CI gate with unchanged tests and coverage thresholds. Record the tested tree and limitations.

Evidence and pruning decision: [runner preflight learning record](learning-log.md#2026-11-06-isolated-validation-runner-preflight).

- UI/component/badge/route change: run touched Vitest tests plus `bun run ci:static`; include a browser smoke, screenshots or DOM proof for visible changes.
- CLI change in `packages/clawhub/`: run the package-local verify contract:

```bash
cd {{you.checkouts}}/clawhub
bun run --cwd packages/clawhub test
bun run --cwd packages/clawhub verify:build
bun run --cwd packages/clawhub test:artifact
bun run --cwd packages/clawhub verify
```

- Convex/backend change: run the targeted backend tests and, if local env is configured, push/check functions with `bunx convex dev --once` before relying on `convex run`.
- API/security/moderation change: add tests for malformed/null/scalar bodies, negative auth/spoofing paths, capped/paginated data, and any public-doc examples. Run targeted backend Vitest, `bun run ci:unit`, `bun run ci:types-build`, and `git diff --check`.
- Publish/install/search bug: use the flows in `docs/manual-testing.md` or `docs/quickstart.md` to reproduce the real workflow.
- E2E or flake fix: provide pre-fix reproduction and post-fix repeated passes. For local-auth/browser checks, record any port or credential blocker and the substitute evidence actually obtained; preflight a fallback runner as above.
