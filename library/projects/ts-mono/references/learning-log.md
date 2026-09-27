# ts-mono learning log

## 2026-09-16: solve trust at the owning bootstrap seam

Sources: https://github.com/meridianlabs-ai/ts-mono/pull/628 and
https://github.com/meridianlabs-ai/ts-mono/pull/649
Classification: explicit maintainer rejection paired with accepted replacement
Observation: The broader security contribution was closed as out-of-scope
complexity, while the accepted replacement enforced the same trust model at
the bootstrap and route-resolution seams, reused one browser-direct fetch
policy, and avoided a per-fetch grant registry and custom URL sanitizer.
Adopted rule: For log-location trust changes, classify authorities and
proposals where the backend is resolved, gate only link-proposed locations,
and keep transport hardening shared. Add downstream machinery only when the
accepted contract cannot be expressed at that owning seam.
Next action: During design review, compare the proposed production surface to
the narrowest current ownership seam before implementation; treat equivalent
security coverage with materially less state and plumbing as the preferred
shape.

## 2026-09-14: preserve lifecycle and state semantics in Scout migrations

Sources: https://github.com/meridianlabs-ai/ts-mono/pull/638 and
https://github.com/meridianlabs-ai/ts-mono/pull/639
Classification: accepted peer outcomes with verified review repairs
Observation: The React Query refactor was merged after limiting derived-query
retention for closures over replaced tables and restoring parse-failure
diagnostics. The final AG Grid-to-TanStack migration was merged after changing
writes to consume the latest Zustand state and preserving hidden-column filter
and keyboard behavior; its shared `VirtualList` change was also reviewed as a
cross-app boundary.
Adopted rule: Centralize Scout server query keys and typed invalidation tags;
use observer-scoped retention for table-backed derivations and keep failures
observable. For dataframe migrations, use latest-state functional updates and
verify filter, focus, footer, export, persistence, and cross-app virtual-list
semantics rather than accepting structural equivalence alone.
Next action: Apply these checks to future Scout query, dataframe, and shared
virtualization work; do not reintroduce AG Grid paths.

## 2026-09-10: distinguish worktree serialization from package concurrency

Sources: `/Users/dejain/nvidia/oss/.pulsar/tasks/ts-mono-sweep-20260910-172611.md`
and https://github.com/meridianlabs-ai/ts-mono/pull/632
Classification: repeated local validation behavior with a pending peer repair
Observation: After sibling worktree suites were serialized, the first cold
root runs on #569 and #570 still timed out in Scout
`useColumnSizing.test.ts` because one Turbo graph runs package tests
concurrently. The exact file passed 10/10 in isolation and each unchanged
branch then passed all 9 root tasks. Open peer PR #632 independently replaces
the dynamic hook import, but that repair is not yet accepted on `main`.
Adopted rule: Serialize full graphs across worktrees, but classify this exact
current-main timeout with an isolated-file proof and one branch rerun. Do not
transplant the pending fixture change into unrelated PRs.
Next action: Remove the baseline-workaround guidance if the fixture repair
lands on `main`; until then, require both rerun proofs and exact-head hosted CI.

## 2026-09-10: serialize full-workspace tests across local worktrees

Sources: `/Users/dejain/nvidia/oss/.pulsar/tasks/ts-mono-sweep.md` and
`/Users/dejain/nvidia/oss/.pulsar/tasks/ts-mono-sweep-20260910-102212.md`
Classification: repeated local validation behavior
Observation: Two parallel multi-worktree root test passes produced unrelated
Scout hook timeouts. In the latest pass,
`useColumnSizing.test.ts` timed out during the #628 root run, then passed 10/10
in isolation and the unchanged branch passed all 9 root test tasks when rerun
alone.
Adopted rule: Run full `pnpm test` graphs serially across local worktrees. If a
hook timeout appears under shared-host contention, rerun the exact test file in
isolation and then rerun that branch alone before treating it as a code defect.
Next action: Keep focused tests parallel when safe, but serialize full workspace
test graphs during future ts-mono sweeps.

## 2026-09-09: defend log-authored input at shared boundaries

Sources: https://github.com/meridianlabs-ai/ts-mono/pull/621 and
https://github.com/meridianlabs-ai/ts-mono/pull/622
Classification: accepted peer outcomes
Observation: Two recent security fixes were accepted by filtering dangerous
prototype keys at the normalization boundary and hardening the shared rendered
HTML and link sanitizer, with focused boundary regressions.
Adopted rule: When log-authored data can reach several consumers, enforce the
security invariant at the earliest shared normalization or consumption seam
and exercise alternate representations in tests rather than patching one UI.
Next action: Apply this rule to future log, journal, URL, and rendered-content
work, while preserving transport-specific behavior at the boundary.

## 2026-09-04: refresh the owning seam before reviving stale work

Source: https://github.com/meridianlabs-ai/ts-mono/pull/373#issuecomment-5516404723
Classification: authoritative maintainer direction
Observation: A security-hardening PR was closed after the viewer bootstrap and
data layer moved; 23 of 36 files conflicted. The maintainer preserved the goal
as issue #615 and explicitly requested a smaller implementation at
`app_config/resolveAppConfig()`.
Adopted rule: Re-trace current ownership before reviving an old implementation;
when architecture moved, implement the preserved contract at the new seam
instead of rebasing a broad stale diff.
Next action: Screen issue #615 from current `main` and use the old PR only as
policy and test-design evidence.

## 2026-09-04: generated API work must be current and coordinated

Source: https://github.com/meridianlabs-ai/ts-mono/pull/477#issuecomment-5134712465
Classification: verified duplicate outcome
Observation: A generated-type PR became empty after equivalent work landed on
`main`; the accepted change also updated the other generated copy and fixtures
that the stale PR omitted.
Adopted rule: Immediately before generated API work, diff current `main` and
check both app-specific generated surfaces plus their fixtures and parent
repository schema state.
Next action: Close or avoid a generated-only candidate when current `main`
already contains the schema output.

## 2026-09-04: distinguish dependency updates from migrations

Source: https://github.com/meridianlabs-ai/ts-mono/pull/535#issuecomment-5327866807
Classification: authoritative maintainer direction and verified CI failure
Observation: A routine major-version Dependabot PR broke the API across both
apps and was closed with an ignore instruction because the update required a
deliberate migration.
Adopted rule: If a major dependency bump changes public APIs across workspaces,
screen it as a migration with explicit direction and both app e2e lanes, not as
a routine lockfile update.
Next action: Reject unattended major-bump candidates whose required code
migration is not separately approved.

## 2026-09-20: screen issues through the REST API, and check numbers are issues before PRs

Source: scheduled repair+replenish run, main at f5a3ce3a, code-verified screen of #614/#503/#474/#470/#454/#385
Classification: verified project-state observation
Observation: `gh search issues --owner meridianlabs-ai --repo ts-mono` returned cross-repo noise mixed with real numbers (e.g. MiniMax/Inspect backend issues that do not exist in this repo) and silently ignored the `--no-assignee` flag, while the REST `repos/meridianlabs-ai/ts-mono/issues?state=open` endpoint returned the authoritative 44-entry list. Worse, the six numbers treated as uncategorized unassigned issues were all open PRs by other contributors (Aprillion #614 draft; rasmusfaber #503/#474/#470 drafts and #385; brandly #454 ready-for-review; rasmusfaber #603 byte-identical duplicate of #385) — occupied work, not candidate issues. PRs and issues share one number namespace, so any screen must check for a `pull_request` key before treating a number as an issue.
Adopted rule: Never screen from `gh search` output alone; confirm the candidate set against the REST issues endpoint, and disqualify any number that is an open PR before evaluating it as a contribution candidate.
Next action: Re-run the screen this way on every future replenish until GitHub search output is verified sane.

## 2026-09-19: re-screen open issues against current main before every run

Source: scheduled repair+replenish run, main at f5a3ce3a, live code evidence
Classification: verified project-state observation
Observation: Six of the eight unassigned open issues were stale, each fixed on
main without the issue being closed: #525 (merged #568 removed the vestigial
list-position cleanup), #406 (beginActivation now attaches a rejection handler
and marks failed activations for retry), #407 (epoch/supersede fence in
replicationControl.ts replaced the A/B activation race), #335 (syncLogs awaits
engineReady before the serialized sync), #395 (logsListingRead.ts:171 now counts
with the slash-terminated folder path, the issue's suggested fix), and #361
(the batched-header listing architecture is gone; log listing is now
react-query/IDB-backed, so the measured failure mode needs re-measurement).
Only #631 (Messages-tab evidence selection, mirroring landed #459 machinery)
qualified as an independent contribution; #114 remains too broad and
deployment-dependent for unattended work.
Adopted rule: Never screen from issue text alone; verify the cited code still
exists and fails the same way on current main before treating an issue as a
replenishment candidate.
Next action: Consider evidence-backed stale comments on 525/406/407/335/395/361
so maintainers can close them; do not close others' issues unilaterally.

## 2026-09-21: replenish blocked — candidate pool exhausted at 16 open issues

Source: scheduled replenish run, main at b53672e9, code-verified screen of all 16 open issues
Classification: verified project-state observation
Observation: The open-issue pool shrank to 16 entries: 5 already covered by live authored PRs (#631/#680, #401/#667, #483/#629, #270/#570, #269/#664), 5 fixed on main but still open (#525 via #568, #406 via rejection-handler refactor plus #409 lint rule, #407 via epoch/supersede fence, #335 via replicationService deletion in #389, #395 via slash-terminated count in #444), 4 assigned to maintainers (#555/#436/#263 brandly, #306 craig-meridian), and 2 broad needing direction (#361, #114). This independently reproduces the 2026-09-19 code-verified screen. No bounded, unassigned, unfixed issue remains; published nothing this run.
Adopted rule: When a code-verified screen exhausts the pool, publish nothing and record slot-level blockers rather than stretching a broad issue into a contribution.
Next action: Consider evidence-backed stale comments on 525/406/407/335/395/361 so maintainers can close them; do not close others' issues unilaterally.
