# Inspect Evals bootstrap report

Snapshot: 2026-09-14
Canonical repository: https://github.com/UKGovernmentBEIS/inspect_evals
Default branch at snapshot: `main` at `a89ec031839514d91ed9679f00900c2847934f74`

## Observed contribution contract

- The [contribution guide](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/CONTRIBUTING.md) accepts bug fixes and updates to existing evals, requires an issue and assignment before implementation, and requires unit plus relevant end-to-end evidence.
- [AGENTS.md](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/AGENTS.md) requires draft agent-authored PRs, the standard PR template, pre-change context reads, and no agent replies to human reviewers. [The PR template](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/.github/PULL_REQUEST_TEMPLATE.md) asks separately about eval impact, task versions, user consequences, changelog fragments, and contributor-facing documentation.
- New eval code is no longer accepted under `src/`. The [register guide](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/register/README.md) routes external evals through a register-submission issue and automated metadata PR.
- No public numeric per-author PR cap was found in the repository instructions inspected on 2026-09-14. The Starfighter target and cap is therefore the default 5, subject to live policy refresh and the issue-assignment gate.

## GitHub access path

- The canonical repository is public and HTTPS clone completed. Public repository, issue, PR, and check pages are readable.
- Local `gh auth status` reports the configured `{{you.github}}` token as invalid. The public REST API was also exhausted for the shared unauthenticated address during bootstrap.
- No `{{you.github}}/inspect_evals` fork existed over the tested SSH path, and no readable default SSH key was available. Authenticated GitHub mutations, fork creation, assignment, draft PR creation, review replies, and check reruns remain unverified until authentication is restored.
- Git transport and GitHub API authority must be tested independently after authentication. Any history rewrite must target the contributor fork and use `--force-with-lease`.

## Architecture and ownership map

- [`pyproject.toml`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/pyproject.toml) declares Python 3.11 through 3.13 support, the `inspect_ai` plugin entry point, root dependencies, eval extras, dependency groups, and the pinned `uv` requirement.
- [`src/inspect_evals/_registry.py`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/src/inspect_evals/_registry.py) registers bundled tasks. Each `src/inspect_evals/<eval>/` directory normally owns its task construction, datasets, solvers, scorers, metadata, README, and sandbox assets.
- [`src/inspect_evals/metadata.py`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/src/inspect_evals/metadata.py) validates internal and external eval metadata, task versions, runtime metadata, and external assets.
- [`register/`](https://github.com/UKGovernmentBEIS/inspect_evals/tree/main/register) contains metadata for externally maintained evals. The register workflows delegate policy code to `.github/scripts/register_submission/`.
- [`tools/generate_readmes.py`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/tools/generate_readmes.py), the asset generators, and changelog tooling produce or check derived artifacts from `eval.yaml` and other source files.
- `tests/<eval>/` provides focused tests. `.github/workflows/checks.yml` runs fast quality checks; `.github/workflows/build.yml` dispatches heavy tests to an external runner and gates fork code behind `ok to test`.
- `packages/<eval>/` contains isolated packages whose lockfiles and tests are maintained separately from the root environment.

## Design, coding, and testing conventions

- [Development context](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/DEVELOPMENT_CONTEXT.md) prioritizes reproducible and comparable measurements, distinguishes model failures from instrument failures, and requires source-owned generation for derived artifacts.
- [Task versioning](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/TASK_VERSIONING.md) separates comparability and interface versions. Score-affecting or interface-affecting changes require the corresponding bump analysis.
- [Package versioning](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/PACKAGE_VERSIONING.md) and `tools/check_changelog.py` govern `changelog.d` fragments for user-consequential changes.
- [`Makefile`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/Makefile) defines `make check`, focused pytest invocation through `uv`, isolated-lock maintenance, docs generation, and dry-run cleanup.
- Fork PR pushes revoke `ok to test`; the heavy external suite must be described as skipped until a maintainer reviews the new head and reapplies the label.

## Technology and toolchain map

- Language and runtime: typed Python, Python 3.11 to 3.13.
- Package and environment manager: repository-pinned `uv` 0.12.5 with `uv.lock` and dependency groups.
- Build metadata: PEP 517 project metadata in `pyproject.toml`; bundled tasks load through the `inspect_ai` entry point.
- Quality: Ruff formatting and linting, mypy, pytest, pre-commit, mdformat, markdownlint, actionlint, a repository workflow-security linter, zizmor, eval autolint, changelog checks, generated README checks, and asset-manifest checks.
- Documentation: Markdown plus Quarto under `docs/`.
- Environment-sensitive lanes: datasets and Hugging Face access, Docker or other sandboxes, slow tests, external test dispatch, model credentials and paid inference, and eval-specific isolated packages.

## Merged PR patterns

- [PR #2393](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2393) changed seeded GPQA choice ordering. It included a task comparability and interface version update, README and package changelogs, a golden seed assertion, focused tests, Ruff, mypy, autolint, and generated Markdown checks. Automated review identified missing version and golden-test details; the follow-up commit addressed them before merge.
- [PR #2382](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2382) added the scoring-change gate and its verification guidance, showing that scorer and grader-consumption edits use a dedicated review boundary.
- [PR #2422](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2422) fixed AgentBenchOS test-split ground truth and is the current base commit, reinforcing that fixture paths and expected-answer scripts are measurement behavior.

## Closed-unmerged PR patterns

- [PR #2133](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2133) proposed broader PaperBench blacklist monitoring. The issue and repository context record that maintainers closed it after determining that the reference implementation and stated research use case did not support the broader behavior. A plausible coverage improvement is insufficient when it changes evaluation fidelity.
- Recent closed-unmerged listings included [PR #2267](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2267), [PR #2243](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2243), and [PR #2265](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2265). Their closure reasons were not available from the public evidence path used in this bootstrap, so no reusable rule is inferred from their state.

## Rules adopted in the project skill

- Keep score fidelity, task-version decisions, generated artifacts, and environment-sensitive validation in the same change contract.
- Treat issue assignment and existing-development links as publication gates.
- Treat fork external-test authorization as head-specific; skipped checks are not green checks.
- Reserve human-review replies for the user and label permitted agent-authored automated-review replies.

## Unknowns and refresh triggers

- Refresh authenticated GitHub read and mutation capabilities, contributor fork transport, commit-signing expectations, and live authored queue immediately after login is restored.
- Refresh this profile when `AGENTS.md`, `CONTRIBUTING.md`, `DEVELOPMENT_CONTEXT.md`, `TASK_VERSIONING.md`, the PR template, `pyproject.toml`, `Makefile`, or the workflow-security model changes.
- The first contribution must verify the focused commands for its changed eval and record every unavailable dataset, model, sandbox, or external-test boundary.
