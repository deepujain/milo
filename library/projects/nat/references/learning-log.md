# NAT learning log

## 2026-09-21 reporter-implementation signal

- Issue body phrasing "Added regression tests" (or any past-tense implementation
  claim) in a bug report signals the reporter already has a fix, even with zero
  comments, zero assignees, and no linked PR yet. On #2250 the reporter's own
  PR #2251 appeared six minutes after my claim comment; a peer duplicate #2252
  followed. Per the contribution guide, a claim comment is not permission to
  duplicate an announced implementation, so I withdrew the claim and deleted the
  local branch without publishing. When that phrasing appears, check the issue
  timeline and the reporter's recent PRs once more immediately before posting a
  claim comment, and prefer a question ("do you plan to open a PR?") over an
  outright claim.
- `langchain-core` (single package, `~=0.3`) was installed into the shared
  `~/workspace/venvs/nat-test` venv so `DatasetHandler`-level tests run
  (intermediate_step_adapter imports `langchain_core.agents.AgentAction`).
  Handler tests went from 5 errors to 11 passed after the install.

## 2026-09-17 bootstrap

- Recurring duplicate closures: [2203](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2203),
  [2173](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2173),
  [2171](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2171), and
  [2214](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2214).
  Read issue bodies for author-owned implementations, comments for links, and
  PR titles/files before claiming. A formally unassigned issue is not unowned.
- Maintainer direction: [2148](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2148)
  deferred public runtime exports; [2147](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2147)
  rejected filter accessors without a necessary runtime contract. Avoid speculative
  public API expansion and consult existing configuration surfaces first.
- Placement: [2109](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2109) was
  redirected to the Examples repository; [1793](https://github.com/NVIDIA/NeMo-Agent-Toolkit/issues/1793)
  directs orchestration functionality to the plugin API. Verify ownership and
  destination before implementing third-party integrations.
- Verified accepted repair: [2134](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2134)
  required an AutoAPI docstring-formatting correction despite passing package tests.
  For changed docstrings, include the documentation build in the proof.
- Accepted dependency fix: [2209](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2209)
  combined dependency constraints with clean-environment import/CLI evidence and
  corresponding lockfiles. Package metadata tests alone are weaker than a real
  resolver/import check.

Adopted these rules in SKILL.md. No repository runtime/code changes were made.

## 2026-09-21 replenish screening confirmation

- New issue #2245 (MLflow exporter auth, nitesh-ftr, 2026-09-21T20:58:06Z) was the
  only new open issue since the 08:21Z full tail screening. It was a qualified
  unclaimed bug: zero comments, zero assignees, no cross-referenced open PR in its
  timeline, and the reporter has no open PRs. Claimed, fixed, and published as
  #2246. The 08:21Z tail mapping holds for all other open issues; re-screen only
  the delta.
- venv note: /tmp is wiped between runs on this host; the mid-run test venv
  vanished. Keep long-lived test venvs under ~/workspace/venvs/.

## 2026-09-21 CodeRabbit case-insensitivity follow-up repair

- On PR #2246, two new CodeRabbit Minor findings on the repaired head were both
  valid: (1) the cleartext-credential warning matched `Authorization` schemes
  case-sensitively, missing lowercase `bearer `/`basic ` values; (2) the
  plain-dict header merge kept both `Authorization` and `authorization` keys,
  and since the real consumer (OTLPSpanExporterHTTP) feeds the dict into
  requests' CaseInsensitiveDict, the last-inserted case variant wins and could
  silently replace the auth-config token with a lower-precedence configured value. Fixed with a case-insensitive scheme
  match and a `_merge_headers` helper that normalizes header names at each
  merge boundary (OTEL env < config headers < auth config < experiment-id).
- Design judgment on bot feedback: CodeRabbit asked to hard-reject cleartext
  credentials instead of warning. Kept the warning with a thread reply: a
  rejection would be a breaking behavioral change for existing internal-network
  HTTP tracking servers while the PR is non-breaking auth support; maintainer
  call invited. Bot findings get code fixes when valid, rationale replies when
  they are design disagreements.
- Tooling caution: secret-adjacent words in test literals (e.g. the word
  "token") are transformed to `<redacted>` in tool *output* display only;
  muse.edit/muse.write preserve the actual bytes on disk (verified with
  `grep -c` returning 0 for the literal artifact). Verify with byte counts or
  test runs, never by visual comparison.

## 2026-09-21 issue-ownership screening

- Zero-comment issues can still be claimed. On the 08:21Z run, #2224, #2220, and
  #2229 had no comments and no assignees, but each carried an open
  reporter/peer PR discoverable only through the issue timeline's
  cross-reference events (#2225 anishmehta24, #2221 AnishPatel526, #2237
  Shubham-Padkonde). Always screen the issue timeline for cross-referenced
  open PRs, not just comments and assignees, before treating an issue as
  unclaimed.
- Older open-issue mapping verified 2026-09-21: every bug-shaped open issue is
  independently owned by a reporter or peer open PR (#2224/#2225, #2220/#2221,
  #2229/#2237, #2230/#2234, #2212/#2215, #2223/#2226, #2177/#2178, #2185/#2192,
  #2184/#2191, #2183/#2186, #2235/#2236, #2241/#2242, #2243/#2244, #2248/#2249
  (reporter anishmehta24, own PR #2249 still open); #2238 is
  {{you.github}}'s own issue served by #2239. Until the open-issue set changes,
  re-screening the tail adds no qualified candidates. Update 2026-09-22
  10:18Z: #2250 reporter-owned (reporter PR #2251 open, peer #2252 closed);
  newest open issue unchanged since the 09:18Z run. Update 2026-09-22
  12:21Z: re-verified, still #2250 as newest, reporter-owned; tail mapping holds.

## 2026-09-20 first publication

- [2239](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2239) verifies the fork-push and PR-creation path through authenticated `gh`. DCO and Branch Checker passed; copy-pr-bot requires authorized runner vetting. Label mutation was denied for the contributor: request the exact category and breaking/non-breaking labels from a maintainer rather than retrying the same denied mutation.
- A supported Python 3.12 environment with editable core and ATIF packages ran the queue utility regression through the normal root conftest (nine focused and adjacent tests passed). Minimal core installation does not supply `nat.test.functions`; broader FastAPI tests require the test extras. Preserve that distinction when reporting local proof.
- CodeRabbit on [2239](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2239) identified redundant async markers. The public `.coderabbit.yaml` test-path instructions explicitly prohibit them; `.pytest.ini` uses auto mode. Removed the markers and reran the nine tests. Read path-specific bot instructions before implementation.
