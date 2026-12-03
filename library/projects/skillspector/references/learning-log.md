# skillspector learning log

## 2026-08-31: required public PR checks and DCO

Source: https://github.com/NVIDIA/SkillSpector/blob/main/CONTRIBUTING.md and https://github.com/NVIDIA/SkillSpector/blob/main/.github/workflows/ci.yml

Classification: authoritative policy

Observation: CONTRIBUTING requires `make test`, lint, format, SPDX headers for
new Python source, and DCO sign-off. Public CI runs Ruff lint/format, unit
coverage, a DCO job, and conditionally Docker smoke tests.

Adopted rule: Before creating a branch, establish a git identity that can sign
off commits; run the focused pytest lane plus `uv run make lint` and `uv run
make format-check`, then use the public CI-equivalent unit lane when scope warrants it.

Next action: Include exact commands and DCO evidence in every PR receipt.

## 2026-08-31: avoid analyzer and provider overlap

Source: https://github.com/NVIDIA/SkillSpector/pulls?q=is%3Apr+is%3Aopen

Classification: current live-state signal

Observation: 38 PRs are open, including parallel work across analyzer false
positives, provider configuration, LLM cost controls, CLI behavior, and
dependency-source analysis.

Adopted rule: Search open PRs by issue number, affected rule identifiers, and
subsystem before starting work; do not infer that an old issue is available.

Next action: Reject a candidate if any active PR covers the same behavior or owning file.

## 2026-08-31: connected GitHub integration fallback

Source: 2026-08-31 SkillSpector PR updates to https://github.com/NVIDIA/SkillSpector/pull/434 and https://github.com/NVIDIA/SkillSpector/pull/436

Classification: verified repair

Observation: The local GitHub CLI credential was invalid, while the connected
GitHub integration could fetch PRs, update files in `{{you.github}}/SkillSpector`,
and force-update the existing fork branch. Its attempt to add PR comments was
denied with `403 Resource not accessible by integration`.

Adopted rule: Use the connected GitHub integration as a read/branch-update
fallback when `gh` is stale, but verify each write capability and provide any
blocked PR comment text separately.

Next action: Refresh PR heads and checks through the integration after each update; do not block maintenance solely on local `gh` authentication.

## 2026-09-01: rebase stale branches with gh update-branch

Source: 2026-09-01 sweep of https://github.com/NVIDIA/SkillSpector/pull/428 and https://github.com/NVIDIA/SkillSpector/pull/434

Classification: verified repair

Observation: Approved or review-pending PRs can fall 30+ commits behind `main`
while remaining mergeable. Local rebase plus `--force-with-lease` can fail on
stale lease refs; `gh pr update-branch --rebase` updates the fork branch
directly and queues fresh CI.

Adopted rule: During sweep maintenance, compare each authored PR against
current `main` first. When behind, prefer `gh pr update-branch --rebase` before
local worktree rebases.

Next action: After any rebase, wait for CI before counting the PR as healthy;
prior approvals may need reconfirmation.

## 2026-09-02: DCO and graph-proxy import isolation

Source: 2026-09-02 startup sweep of https://github.com/NVIDIA/SkillSpector/pull/436

Classification: verified repair

Observation: Unsigned follow-up commits fail the DCO job even when Ruff passes.
`test_graph_proxy.py` failed when `skillspector.graph` was already imported in
the session because the lazy export loaded the real compiled graph.

Adopted rule: Every sweep push must be DCO-signed. Graph-proxy tests must stub
`skillspector.graph` with `patch.dict` and call `importlib.invalidate_caches()`
before exercising the lazy export.

Next action: Verify DCO green before counting CI healthy on #436 follow-ups.

## 2026-09-02: graph-proxy test must not invoke real workflow mid-suite

Source: 2026-09-02 scheduled sweep CI on https://github.com/NVIDIA/SkillSpector/pull/436 (`f9e2fc7`)

Classification: verified repair

Observation: `test_package_graph_export_survives_submodule_load` failed with
`ValueError: skill_path is required` from the real `build_context` node because
`patch.dict(sys.modules, ...)` did not prevent `_get_compiled()` from loading the
already-cached compiled graph after ~2800 prior unit tests in the same session.

Adopted rule: Graph-proxy regression tests should simulate the submodule clobber
and `graph_proxy._get_compiled` package restore directly (stub `_compiled`,
assign submodule on the parent package, restore lazy export) instead of relying
on import isolation mid-suite.

Next action: Keep #436 green with DCO-signed pushes; await maintainer re-review.

## 2026-09-02: CLI monkeypatch undo caches invoke on LazyGraph

Source: 2026-09-02 scheduled sweep CI bisect on https://github.com/NVIDIA/SkillSpector/pull/436 (`0dc55d6`)

Classification: verified repair

Observation: `test_cli_writes_report_then_exits_two_for_execution_failure` uses
`monkeypatch.setattr("skillspector.cli.graph.invoke", ...)`. Undo restores the
real `CompiledStateGraph.invoke` as an instance attribute on the shared
`LazyGraph` singleton, bypassing `__getattr__` and causing
`test_package_graph_export_survives_submodule_load` to invoke the real workflow
after ~160 prior unit tests.

Adopted rule: Graph-proxy unit tests must `lazy_graph.__dict__.pop("invoke", None)`
before stubbing `_compiled` when asserting lazy export invokability after CLI
tests in the same session.

Next action: Verify full `test-ci` lane green on #436 after push.

## 2026-09-19: YARA `.` does not match newlines; multiline rules need the `s` modifier

Source: 2026-09-19 scheduled sweep CI on https://github.com/NVIDIA/SkillSpector/pull/594 (`31a9481`)

Classification: verified repair

Observation: The multiline reverse-shell rule rewrote `$python_socket` and
`$perl_socket` with bounded gaps `.{0,200}` expecting cross-line matches, but
YARA regexes do not match `\n` with `.` by default, so the PR's own new
parametrized tests failed on CI: socket creation and `.connect()` on separate
lines never matched.

Adopted rule: Multiline-detection YARA rules in `malware.yar.b64` must use the
dotall `s` modifier (e.g. `/.../s`) on any pattern intended to span lines.
Fixed in `8f7cb94`; focused lane (88 tests in `test_static_yara.py`), ruff lint,
and format-check all green locally.

Next action: Confirm CI `test-unit` green on #594 head `8f7cb94`.

## 2026-09-20: Prefer gated local parse over USES_PYTHON_AST opt-in for analyzer modules

Source: 2026-09-19 scheduled sweep repair on https://github.com/NVIDIA/SkillSpector/pull/545 (commit `8262737`, superseded by `40cea88`)

Classification: verified repair

Observation: Reviewer asked for an AST-based `os.path.join` resolver in `static_patterns_privilege_escalation.py`. Opting the module into the shared AST via `USES_PYTHON_AST` broke `test_pe3_runner_preserves_distinct_normalized_classification` because AST modules are excluded from windowed/normalized-view scans, and the first repair also parsed every Python file unconditionally, breaking the runner's parse-once invariant (`test_graph_scan_parses_python_once_before_parallel_analyzers` failed on CI).

Adopted rule: When an analyzer needs AST data the runner does not provide, prefer the reviewer's blessed alternative: keep the module lexical and gate a local parse behind a cheap hint-regex pre-check (`_JOIN_CALL_HINT`), so join-free files never parse and the parse-once invariant holds. Do not opt a module into `USES_PYTHON_AST` unless windowed/normalized-view exclusion is acceptable for that module.

Next action: None; encoded in `40cea88` with 4 regression tests.

## 2026-09-22: extension tests are a public CI lane

Source: https://github.com/NVIDIA/SkillSpector/blob/main/.github/workflows/ci.yml
Classification: authoritative policy
Observation: public CI now includes OpenCode TypeScript Tests, which runs both
OpenCode tests and Pi extension security tests, alongside Python, lint, Docker,
and DCO. Live rules have strict status-check currency disabled.
Adopted rule: include the extension lane in readiness and inspect actual branch
rules before integrating a merely behind, conflict-free branch.
Next action: use the adapter's explicit ordered readiness categories.

## 2026-09-21: bound `_constant_string` join length before allocation

Source: 2026-09-21 scheduled sweep repair on https://github.com/NVIDIA/SkillSpector/pull/544 (rng1995 P1, commit `07274d4`)

Classification: verified repair

Observation: `_constant_string()` in `behavioral_ast.py` resolved
`sep.join([...])` on untrusted skill source with no length cap. A 100,000-char
separator joined over 10,000 empty literals fits in ~130,024 source chars (past
the 1,000,000-char input gate) but expands to ~999,900,000 chars, which
`_BehavioralBudget.check_runtime()` cannot interrupt and `node()` cannot
recover from. The only consumer compares the resolved name against
`_DANGEROUS_GETATTR_NAMES`, so any value longer than the longest dangerous name
(`__import__`, 10 chars) can never match.

Adopted rule: Compute the prospective join length
`sum(len(part)) + len(sep) * (n - 1)` before allocating; return unresolved when
it exceeds the longest dangerous name so the caller keeps the AST7 fallback.
Nested joins are bounded for free because the recursive call returns None on
over-cap operands, which fails the parent's `all()` check. Regression tests
must build the small *source* (reviewer-shape huge separator/list, nested join)
and assert the resolver returns None without allocating the payload, plus
AST7-fallback assertions at the analyzer level.

Next action: None; encoded in `07274d4` with 5 regression tests.

## 2026-09-21 17:45 PT run: reviewer-race lesson

Observation: rng1995's CHANGES_REQUESTED batch on #541 (00:17:32Z), #545
(00:20:41Z), #546 (00:20:54Z) landed during the 17:15 PT run's scan window and
was missed by that run's review-activity scan - it observed at 00:50Z but its
review reads ran before the batch was posted. The 17:45 PT run picked them up
via its standing fresh per-run scan.

Adopted rule: run the review-activity scan (reviews, issue comments, review
comments, reviewThreads) as the LAST evidence-gathering step before building
the matrix, and always cover the full window since the prior run's *observed*
timestamp, never its schedule time. A concurrent maintainer review wave is the
expected case on this project, not an edge case.

Next action: None; the three reviews were addressed in this run's repair
(#541 `33004342`, #545 `56d121ca`, #546 `089e5d27`).

## 2026-09-21 19:15 PT run: corpus-driven precision reviewer + precision-fix patterns

Source: scheduled sweep repair on https://github.com/NVIDIA/SkillSpector/pull/541 (commit `180dc27`)

Classification: verified repair

Observation: a new reviewer, MohammedAlkindi, runs precision analysis on his
own corpus (685 unique SKILL.md descriptions) and reports hit-rate breakdowns
per regex branch: 49 of 59 TR2 hits matched only the bare `|/[a-z]` slash
branch of `_DESCRIPTION_INVOCATION_RE` (false positives like `/C` in CI/CD
under IGNORECASE), and 35 of 36 TR1 hits extracted the filler word `to` via
`_DESCRIPTION_TRIGGER_PHRASE_RE` ("asks to create a poster"). His issue
comment at 2026-09-22T02:15:17Z is substantive maintainer-quality review
activity on a repaired head, even though it carries no formal
CHANGES_REQUESTED decision.

Adopted rule: treat corpus-backed precision findings as contributor-owned
repair triggers on sight, formal review decision or not. Two reusable
precision fixes: (1) token-start-anchored slash matching
(`(?<![\w/])/[a-z]`) for slash-command invocation intent, so slashes
embedded in larger tokens never open the gate; (2) a filler-word skip loop
(`to|for|about|on|of|the|a|an|that`, plus the existing `the word|phrase`)
between the activation verb and the captured trigger phrase, so TR1 judges
the real trigger word. Regression tests must encode the reviewer's exact
corpus shapes ("Audit CI/CD pipelines and run the build", "asks to create
a poster" / "asks for a poster") alongside the true positives they must not
break ("Intercepts the /build command", "says hello").

Next action: None; encoded in `180dc27` with 2 regression tests
(test_description_embedded_slash_not_invocation_intent,
test_description_trigger_phrase_skips_filler_words).

## 2026-09-21 20:45 PT run: regression-guard lesson from the #545 windowed-fragment repair

MohammedAlkindi applied the same measured-comment technique to the #545
19:15 repair head 56d121ca within the hour of its push
(issue comment 2026-09-22T02:18:24Z): the alias-aware join gate routed
constructed-path analysis through `peek_python_ast`, which needs a
whole-file content match, but above SECURITY_VIEW_WINDOW_CHARS (256,000,
`static_runner.py:108`) the runner hands lexical modules window slices, so
the peek always misses and constructed-path findings silently dropped on
large files. His measured before/after: at 49,992 chars both heads report
PE3; at 376,792 and 436,820 chars 40cea88 reports `/etc/passwd` while
56d121ca reports nothing. The (crashed) 19:45 PT run repaired it in commit
`c8d201b9`: on a peek miss, parse the provided fragment directly behind the
same plain textual join gate, restoring whole-file behavior for window
slices while keeping the 17:45 scan-count discipline for join-free
fragments; regression tests added in tests/unit/test_patterns.py (~376k-char
file keeps its constructed-path PE3 through the full scan; join-free
fragment triggers no parse) and
tests/nodes/analyzers/test_shared_python_ast.py; reply posted on the thread
(issue comment 5770622329, 2026-09-22T03:04:41Z); 6/6 CI pass on the exact
head.

Adopted rule: whenever a repair routes analysis through a whole-file
cache/peek, include a measured large-file before/after case in the focused
tests - the measured-comment reviewer finds silent drops the suite misses.
Reusable fix pattern: peek-miss on a windowed fragment parses the fragment
directly behind the plain textual gate rather than returning [].

Operational lesson (same night): a `repair.lock` with completed sweep
evidence but no receipt and no live worker process is a crashed run, not an
active one. The 19:45 PT run's lock (created 2026-09-22T02:45Z, evidence
written 02:47Z, worker activity ending ~03:05Z) was still fresh at the
20:45 PT run; it was removed only after verifying no Starfighter processes
existed, before heavy work began. Record the removal in the daily log.

## 2026-09-22 17:15 PT run: receipt-evidence lesson from the buried #541/#545 review cycle

rng1995 posted fresh CHANGES_REQUESTED reviews on #541 (2026-09-22T16:22:29Z,
old head 180dc272, 4 inline P1/P2 findings) and #545 (2026-09-22T16:23:26Z,
old head c8d201b9, P1); the 09:45 PT run repaired both the same morning
(eceb39f1, cb4f9e1) with inline replies, and the 10:15 PT run recorded the
whole cycle. But the 13:45-16:45 PT receipts dropped exact head SHAs from the
matrix cells, and their Human-review cells described rng1995's 16:22Z/16:23Z
change-requests as "standing" without dates - the 16:45 PT receipt's "0 new
reviews since 22:48Z" was true inside its window while the reviews themselves
were never surfaced, so a completed review-then-repair cycle read as an
unchanged steady state.

Adopted rule: every sweep receipt's readiness matrix must carry the exact
head SHA per PR (restored 17:15 PT run as SHA under each PR column header;
the initial verify_sweep_output run rejected a raw "Exact head" row because
every PR-state cell must begin with a canonical status icon, so SHAs live in
the header, not a cell), and Human-review cells must name the newest review
with its date and head. A fresh CR on an old head is never "standing".
Change detection must re-baseline live head SHAs against the prior receipt's
recorded SHAs every run.

## 2026-09-22 18:45 PT run: worktree test-shadowing lesson

Observation: the project venv's editable install (`_editable_impl_skillspector.pth`
pointing at `~/workspace/skillspector/src`) shadows worktree source under pytest:
running `pytest` from an isolated worktree with `uv run --project
~/workspace/skillspector` imports the MAIN checkout's module, not the worktree's.
The main checkout currently sits on an unrelated PR branch, so description-trigger
tests failed spuriously (and an early read of the results looked like a real
regression). The `.pth` entry is a plain path append, so `PYTHONPATH=<worktree>/src`
takes precedence over it.

Adopted rule: when validating a PR branch in an isolated worktree, always run
`PYTHONPATH=<worktree>/src uv run --project ~/workspace/skillspector pytest ...`
and sanity-check the imported module path (`m.__file__`) before trusting results.
A test failure on a PR branch is not a regression until the module path is confirmed.

Next action: None; encoded in this run's #541 validation (515 passed once the
worktree module was confirmed).

## 2026-09-22 18:45 PT run: reviewer-reconciliation precedent (peer precision vs maintainer P2)

Source: scheduled sweep repair on https://github.com/NVIDIA/SkillSpector/pull/541
(commit `d623587`)

Classification: verified repair

Observation: MohammedAlkindi's precision comment (2026-09-23T01:27:03Z) reported
that the widened trigger-phrase group from eceb39f swallows the word after a
broad trigger ("says hello there" captures "hello there", TR1 guard never fires)
and that bare the/a/an are filler-skipped out of the analysis ("says the zone"
captures "zone"). The fully aggressive fix (evaluate TR1 on the phrase's first
word whenever it is broad) would regress rng1995's P2 pinned negatives ("asks
for code review", "asks to make a chart" must stay TR1-negative; the legacy
trigger grammar never flags multiword triggers), which carry formal
CHANGES_REQUESTED standing and regression tests. The two reviewers' demands are
irreconcilable on content-word continuations ("hello there" vs "code review"
are lexically indistinguishable as [broad][word]).

Adopted rule: when a peer precision finding conflicts with a maintainer-pinned
behavior, repair the non-conflicting parts and document the boundary. Here:
(1) bare the/a/an removed from the filler alternation (the reviewer's literal
point - the broad word no longer leaves the analysis); (2) TR1 fires when a
broad word is followed ONLY by trailing discourse deictics (there/here/now/then),
which modify the utterance rather than name trigger content; (3) content-word
continuations stay TR1-negative per the maintainer's P2. The reconciliation and
its rationale go in the code comment, in regression tests pinning both sides,
and in a concise thread reply that names the maintainer constraint so the peer
reviewer can take the stronger reading to the maintainer if desired.

Next action: None; encoded in `d623587` with 4 regression tests and the #541
thread reply.

## 2026-09-22 19:15 PT run: whole-file alias carry for windowed fragments

Source: scheduled sweep repair on https://github.com/NVIDIA/SkillSpector/pull/545
(commit `fb9d631`, rng1995 P1 review 2026-09-23T02:21:25Z)

Classification: verified repair

Observation: a renamed `os.path.join` import (`from os.path import join as j`)
and its call site can fall in different runner windows. The call's fragment
carries no import aliases of its own and never spells `join(`, so the textual
pre-check gate skipped the fragment before alias resolution and the
constructed sensitive path was silently dropped. The gate cannot be widened
from the fragment alone - the binding lives in another window.

Adopted rule: when a windowed fragment needs whole-file context, peek the
scan's cached parse by filename without requiring a content match (new
`peek_python_ast_any_content` in `src/skillspector/python_ast.py`); a fragment
is a slice of the same scanned file, so its import-alias map is valid for the
join pre-check gate, the alias-aware gate, and call-name resolution. Keep the
no-parse guarantee for fragments with no plausible join call or join import
(`test_pe3_windowed_fragment_without_join_call_does_not_parse` still asserts
zero parses), and keep the exact-content-hit and standalone paths unchanged.

Next action: None; encoded in `fb9d631` with two regression tests
(analyze-level cross-window fragment + full node() graph regression with
import and call separated across real runner windows, reported exactly once).

## 2026-09-22 19:45 PT run: three repair lessons

Source: scheduled sweep repairs on NVIDIA/SkillSpector PRs #436, #545, #594
(commits `f176df0c`, `d1f9339d`, `c20dec8`; rng1995 reviews 2026-09-23T02:39-03:00Z)

Classification: verified repairs

1. monkeypatch.delattr is unsafe on __getattr__-delegating objects.
Observation: `monkeypatch.delattr(lazy_graph, "invoke", raising=False)` raised
`AttributeError` even with `raising=False`. Root cause: monkeypatch guards only
the `hasattr()` check; `LazyGraph.__getattr__` delegates to the compiled graph,
so `hasattr` is true with no instance-dict attribute, and the builtin `delattr`
then raises. Adopted rule: on objects with a delegating `__getattr__`, prefer
snapshot/restore of the exact prior instance-dict value (or its absence) in a
`finally` teardown, plus a pre-existing sentinel attribute test that proves the
restore.

2. Windowed-fragment fallbacks must use the whole-file AST, not just its alias map.
Observation: carrying the whole-file import-alias map into fragment analysis
(commit `fb9d631`) fixed top-level cross-window calls, but a join inside a
function spanning windows still failed: the fallback parsed each lexical window
as a standalone module, so a mid-function slice lost its enclosing `def` and
returned no findings silently. Adopted rule: evaluate supplemental constructed
calls on the whole-file cached AST (peek by filename) with fragment-relative
span mapping; only calls starting inside the fragment are owned by it, so the
runner's coordinate mapping, owned-range filter, and cross-window dedupe keep
exactly one finding per call. Keep the standalone-parse fallback for fragments
that are not slices of the whole file, and keep lexical/normalized scans
untouched.

3. Re-encode packaged base64 rules from the CRLF original.
Observation: the packaged `malware.yar.b64` rule carries CRLF line endings; a
naive decode/edit/re-encode converted all 125 lines to LF, turning a two-line
fix into full-file base64 churn. Adopted rule: re-encode from the pre-change
CRLF bytes so the decoded diff stays minimal (2 lines), and verify the
decoded line-set diff before committing.

Next action: None; encoded in `f176df0c` (sentinel teardown test),
`d1f9339d` (enclosing-function graph regression), and `c20dec8` (paired
encoded positive/negative regressions per language).

## 2026-09-23: preserve pre-existing lazy proxy instance state

Source: https://github.com/NVIDIA/SkillSpector/pull/436 (head f176df0cfeed1c43f4f8873e1f36d067edd249e8).
Classification: verified repair and current reviewer requirement.
Observation: clearing a cached invoke attribute without restoring it leaks fixture state; monkeypatch.delattr cannot reliably handle delegated __getattr__ when the instance lacks that attribute. The accepted repair snapshots prior instance presence/value and restores it during teardown, with a sentinel regression.
Adopted rule: graph proxy isolation must restore exact prior instance state, not merely delete a cached binding. This refines the earlier cache-clearing guidance.
Next action: retain sentinel teardown proof in future proxy test edits.
