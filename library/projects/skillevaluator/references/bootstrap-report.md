# SkillEvaluator bootstrap report

Snapshot: 2026-09-14T23:35:17Z
Canonical repository: https://github.com/NVIDIA/SkillEvaluator
Observed base: `main` at `efcd97ae7e0d2e2179e8a87c5b30c062626f69e7`

## Observed contribution contract

- The canonical default branch is `main`; contributors should use a fork and a
  focused branch. Substantial changes should be discussed first.
- Contributions are Apache-2.0 licensed and every commit must carry a DCO
  `Signed-off-by` trailer. Focused tests are required; the documented local
  gates are `make lint`, `make test`, and `make build`.
- User-visible changes belong in `CHANGELOG.md`. Pull requests use `Summary`,
  `Verification`, and `Release Impact` sections.
- Private benchmark content, secrets, and credentials must not be committed.
  Vulnerabilities use NVIDIA's private security reporting process.

Sources: [CONTRIBUTING.md](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/CONTRIBUTING.md),
[pull request template](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/.github/pull_request_template.md),
[SECURITY.md](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/SECURITY.md).

No repository-specific numeric per-author contribution cap was found. The
Starfighter default target of five healthy open contributions therefore applies,
subject to a live refresh before each replenishment.

## GitHub access path

- Public GitHub pages, unauthenticated API reads, and the canonical HTTPS clone
  worked for repository evidence.
- The initially configured `{{you.github}}` token was invalid and no connected
  GitHub integration was available. A later agent-started device flow was
  authorized successfully and restored the shared account-level `gh` session.
- The contributor fork was created at `{{you.github}}/SkillEvaluator`; SSH push,
  pull-request creation, PR reads, comparison reads, and workflow-run reads were
  verified with PRs #142 and #143.
- Upstream CI, Security, and DCO workflows currently report `action_required`
  for both first-time fork PRs. This is the remaining hosted boundary and needs
  upstream maintainer approval.

Refresh trigger: re-check authentication, fork push, workflow approval, and the
exact PR/comment operation before each delivery.

## Architecture and ownership map

- `src/skillevaluator/cli.py` is the console entrypoint; `cli_core.py` owns
  shared CLI content types and path handling.
- Tier 1 validation and reporters live under `src/skillevaluator/tier1/`.
- Tier 2 embedding and deduplication live under `embedding/` and
  `deduplication/`; provider calls are owned by `embedding/client.py`.
- Tier 3 runtime, Harbor adapters, evaluation, and reporting live under
  `src/skillevaluator/tier3/`.
- Packaged YAML policies/configuration live under `src/skillevaluator/config/`.
  Documentation is a Fern site under `docs/`; tests mirror source boundaries.

Sources: [pyproject.toml](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/pyproject.toml),
[source tree](https://github.com/NVIDIA/SkillEvaluator/tree/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/src/skillevaluator),
[tests](https://github.com/NVIDIA/SkillEvaluator/tree/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/tests).

## Design, coding, testing, and toolchain conventions

- Python is constrained to `>=3.12,<3.14`; `uv.lock` is authoritative in CI.
  The project uses Ruff, pytest, Hatchling/build, and a `make` command surface.
- CI exercises Python 3.12 and 3.13, package builds, parser compatibility,
  platform-sensitive Tier 2/Tier 3 paths, documentation, security installation,
  and DCO. Keep environment-sensitive failures distinct from changed-boundary
  failures.
- Accepted fixes fail closed at the owning boundary, include adversarial focused
  tests, preserve actionable diagnostics, and update the changelog when users
  can observe the behavior.

Sources: [pyproject.toml](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/pyproject.toml),
[Makefile](https://github.com/NVIDIA/SkillEvaluator/blob/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/Makefile),
[workflows](https://github.com/NVIDIA/SkillEvaluator/tree/efcd97ae7e0d2e2179e8a87c5b30c062626f69e7/.github/workflows).

Local environment proof used bundled CPython 3.12.14 in a repository-local
virtual environment. The issue #139 focused test file passed 31 tests; full
lint and package build passed. An unrestricted broad test run selected 6,076
tests: 6,054 passed, 18 skipped, 4 were deselected, and 4 unrelated baseline
tests failed. One failure was CLI golden-surface drift; three were Anthropic
SDK `httpx2` compatibility expectations. This is a disclosed baseline
limitation, not a changed-boundary failure.

## Merged PR patterns

The representative recent sample consistently used source changes, focused
regressions, changelog entries where user-visible, verification receipts, and
DCO sign-off:

- [#129](https://github.com/NVIDIA/SkillEvaluator/pull/129) converted malformed
  policy failures into path-specific CLI errors with focused tests.
- [#104](https://github.com/NVIDIA/SkillEvaluator/pull/104) repaired Harbor case
  identity with substantial regression coverage and a legacy fallback.
- [#135](https://github.com/NVIDIA/SkillEvaluator/pull/135) added narrowly scoped
  HTTP host authorization with documentation, changelog, and adversarial tests.
- [#112](https://github.com/NVIDIA/SkillEvaluator/pull/112) enforced fail-closed
  SkillSpector completeness with broad security-oriented tests.
- [#99](https://github.com/NVIDIA/SkillEvaluator/pull/99) normalized UTF-8 BOM
  handling across validators with focused coverage and a changelog entry.

## Closed-unmerged PR patterns

The bounded sample [#138](https://github.com/NVIDIA/SkillEvaluator/pull/138),
[#113](https://github.com/NVIDIA/SkillEvaluator/pull/113), and
[#67](https://github.com/NVIDIA/SkillEvaluator/pull/67) was closed without merge.
The available unauthenticated evidence did not expose sufficiently direct,
durable closure reasons, so status alone was not converted into project rules.

## Live overlap snapshot

The 2026-09-14 public snapshot showed 15 open pull requests and 16 open issues,
with zero open PRs authored by `{{you.github}}`. Many issues already had active work,
including #125/#126, #122/#123, #120/#121, #118/#119, #90/#100, #79/#83,
#73/#77, and #72/#131. Issue
[#139](https://github.com/NVIDIA/SkillEvaluator/issues/139) had no visible linked
branch or PR and was selected as the narrow replenishment candidate.

## Rules for this project skill

- Prefer the smallest owning boundary and prove the failure before any provider,
  network, or destructive side effect.
- Require source-linked overlap screening and DCO before publication.
- Do not infer a lesson from a closed-unmerged status without direct rationale.

## Unknowns and refresh triggers

- Repository/contributor numeric caps and the exact GitHub write boundary remain
  unknown; refresh before every sweep and after authentication changes.
- Re-scan contribution policy, CI workflows, default branch, Python constraints,
  recent merged/closed work, open overlap, and PR template when their upstream
  revisions change or before relying on this report after 30 days.
