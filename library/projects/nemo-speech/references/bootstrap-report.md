# NeMo Speech bootstrap report

Snapshot: 2026-11-19 UTC, `main` at `16c8a9e64756a33e074b74311ffa52bc18f363a7`
(committed 2026-11-19T20:51:38Z)
Canonical repository: https://github.com/NVIDIA-NeMo/Speech
Requested as: https://github.com/NVIDIA/NeMo (GitHub resolves it to the canonical
repository; `gh api repos/NVIDIA/NeMo` returns `full_name: NVIDIA-NeMo/Speech`).

Read through authenticated `gh` (the contributor account, token auth, HTTPS). A
shallow clone was attempted and declined by the host, so no clone exists and no
upstream command was executed. Files were read from `main` through the contents
API into `.ws-tmp/nemo/` in the Starfighter checkout. Nothing was written to any
other checkout or to GitHub.

## Observed contribution contract

- Identity: default branch `main`, Apache-2.0, not archived, not a fork, 3,701
  forks, 18,768 stars, 470 open issues-and-PRs (144 issues, 326 PRs by search).
  Description still reads "scalable generative AI framework ... LLM, Multimodal,
  and Speech AI"; the README says the repo pivoted to audio and speech.
- Access: the contributor account has `pull: true`, `push: false` (no write, triage or
  maintain). No contributor fork of Speech or NeMo exists. No PR by
  the contributor account in this repository. A fork and the first push are external writes
  outside this run.
- [`CONTRIBUTING.md`](https://github.com/NVIDIA/NeMo/blob/16c8a9e64756a33e074b74311ffa52bc18f363a7/CONTRIBUTING.md):
  send PRs to `main`; one thing per PR (CI, Dockerfile, torch/Python minimums and
  stray files belong elsewhere); sign commits with the DCO text; run relevant
  unit tests; GPU tests need `@pytest.mark.gpu`; a bug fix comes with a test
  that fails without it; CI is powered by copy-pr-bot and needs a maintainer
  `/ok to test <sha>` for contributors who are not trusted; tag `@nithinraok`
  (core, ASR) or `@blisc` (TTS); class naming, Python style and documentation
  rules; "Comment `/review`" for the formal review service.
- [`AGENTS.md`](https://github.com/NVIDIA/NeMo/blob/16c8a9e64756a33e074b74311ffa52bc18f363a7/AGENTS.md)
  (identical to `CLAUDE.md`): speech-only scope, install and style commands, DCO
  sign-off must exactly match the commit author, reproduce-first bug-fix
  discipline, maintainer design rules, "Forbidden Operations" (no direct push to
  `main`, no `.github/workflows/` edit and no test deletion without explicit
  instruction).
- [`.github/PULL_REQUEST_TEMPLATE.md`](https://github.com/NVIDIA/NeMo/blob/16c8a9e64756a33e074b74311ffa52bc18f363a7/.github/PULL_REQUEST_TEMPLATE.md):
  "What does this PR do ?", Collection, Changelog, Usage, pre-check boxes, PR
  type, "Related to #", and a warning never to press "Update branch".
  `.github/ISSUE_TEMPLATE/`: bug report, dev-container bug report, feature
  request; blank issues disabled.
- [`SECURITY.md`](https://github.com/NVIDIA/NeMo/blob/16c8a9e64756a33e074b74311ffa52bc18f363a7/SECURITY.md):
  report through the NVIDIA PSIRT form or `psirt@nvidia.com`, not GitHub.
- No CLA and no AI-contribution policy was found. The repository itself ships
  agent skills (`.claude/skills/`: `fix-issue`, `verify`,
  `nemo-speech-pr-review`, training and quantization skills) and an
  `AGENTS.md`, so agent-assisted work is expected to follow them.
- Contributor cap: none stated in `CONTRIBUTING.md` or `AGENTS.md`;
  `.github/pr-limits.json` returns 404 (checked 2026-11-19).

## GitHub access path

- `gh auth status`: logged in as the contributor account (GH_TOKEN, HTTPS). All reads below
  used `gh api` / `gh search` / `gh pr`; no connector or MCP tool was used.
- Read operations that worked: repository, contents, trees, pulls, issues,
  comments, reviews, check runs, labels, rulesets, search.
- Denied or unavailable: branch protection (`404`, requires admin), org
  membership probe (`404`, not a visible member), and a `git clone` (declined
  by the host before it ran). Search for the user's own PRs returned zero.
- No mutation was attempted. Fork creation, push transport and PR creation are
  unverified and blocked by the run's local-only scope.

## Architecture and ownership map

- Entry points: `examples/<collection>/` Hydra scripts (for example
  `@hydra_runner(config_path="conf", ...)`, YAML in `conf/`), `scripts/<area>/`
  utilities (`speech_recognition`, `speechlm2`, `speaker_tasks`, `tokenizers`,
  `dataset_processing`, `magpietts`, ...), and the `nemo-toolkit` package.
- Modules: `nemo/core` (classes, config, connectors, neural_types, optim,
  utils), `nemo/collections/{asr,audio,common,speechlm2,tts}` (each with models,
  modules, parts, and per-collection extras such as ASR `inference`, `losses`,
  `metrics`, `data`; speechlm2 `streaming` and `vllm`), `nemo/lightning`,
  `nemo/utils`, `nemo/agents`. Dependency direction: collections depend on
  `core` and `common`; `common` holds shared Lhotse data, tokenizers and
  losses.
- Interfaces, state, configuration: `ModelPT` models with structured config
  dataclasses, `.nemo` archives and checkpoints, Hydra YAML, `exp_manager`.
  Released checkpoints and configs must keep their behavior (`AGENTS.md`).
- Tests: `tests/collections/<collection>/`, `tests/core`, `tests/core_ptl`,
  `tests/lightning`, `tests/functional_tests` (shell scripts named `L0_*` and
  `L2_*` that CI jobs call), `tests/e2e_nightly`.
- Docs: Sphinx under `docs/source/` per collection and `starthere/install.rst`.
- Owners: `.github/CODEOWNERS` assigns `.github/`, `docker/`, `requirements/`,
  `pyproject.toml`, `setup.py` and `uv.lock` to `@ko3n1g`, `@chtruong814`,
  `@kajalj22`, `@balasaajay`, and only separates CI ownership from approving
  review eligibility.

## Design, coding, and testing conventions

- Stated guidance: black and isort at line length 119 with
  `skip_string_normalization`; type hints and Google-style docstrings on new
  public code; `raise` over `assert`; loggers over print; imports at the top;
  public API first; no model names in shared code; optional dependencies behind
  `is_module_available`; no `torch.load(weights_only=False)`; tests assert
  expected values, build objects through constructors, are named after behavior;
  300 s per-test timeout.
- Review rubric:
  [`.claude/skills/nemo-speech-pr-review/SKILL.md`](https://github.com/NVIDIA/NeMo/blob/16c8a9e64756a33e074b74311ffa52bc18f363a7/.claude/skills/nemo-speech-pr-review/SKILL.md)
  ("authoritative review rubric"): compatibility with released checkpoints,
  design reuse, data safety, performance evidence, dependency boundaries,
  tests that fail without the change, a "never approve" list (changes the
  description does not explain, broken checkpoints, non-opt-in default changes
  to shared modules, swallowed failures, weakened tests, mechanical sweeps,
  internal paths) and a "leave approval to a maintainer" list (default or
  numeric changes to an existing model, public contract changes, shared
  infrastructure, sprawling or reorganizing changes, dependency, build or CI
  changes, third-party code).
- Current accepted pattern: the outside merges below are small, one-collection
  bug fixes with a regression test, conventional-scope titles
  (`fix(asr): ...`, `fix(speechlm2): ...`), and follow-up commits on the same
  branch.

## Technology and toolchain map

- Languages and runtimes: Python (`requires-python >=3.12`; `.python-version`
  3.13; CI and container on 3.13), torch `>=2.7.0`, CUDA 12 or 13 extras, Hydra
  and Lightning (`lightning>=2.6.6,<2.7`), Lhotse (`lhotse==2.0.0a6` in the ASR
  extra), vLLM and Automodel for speechlm2.
- Dependency and build: `uv` with `uv.lock` (`uv sync --locked --python 3.13
  --extra all --extra cu13 --group test`), setuptools, `docker/Dockerfile`.
- Test: pytest (`unit`, `integration`, `system`, `gpu`, `pleasefixme`,
  `skipduringci` markers), `--cpu`, `--with_downloads`, `pytest-timeout`, shards.
- Quality: pre-commit (`black` 24.10.0 mirror, `isort` 5.13.2, hygiene hooks),
  flake8 and pylint per domain (`.flake8.speech`, `.flake8.other`,
  `.pylintrc.speech`, `.pylintrc.other`), copyright check, detect-secrets
  baseline, CodeQL, codecov.
- Mismatch: `[tool.black] required_version = "24"` versus the `test` group
  `black>=26.3.1` and `code-formatting.yml` `version: "~= 24.3"`. Not resolved
  here; the pre-commit pin is the safe tool.
- Docs: Sphinx via `uv sync --locked --group docs` and `uv run make -C docs html`.
- Command sources: `AGENTS.md`, `CONTRIBUTING.md`,
  `.claude/skills/verify/SKILL.md`, `.pre-commit-config.yaml`,
  `.github/workflows/`.
- Not run on this host: every command above. No clone or environment exists.

## Check cycle

- `CICD NeMo` (`cicd-main.yml`) runs on pushes to `main`, `r**`, nightly, and
  `pull-request/<n>` branches mirrored by copy-pr-bot. Chain:
  `ephemeral-runner-routing` → `pre-flight` → `configure` → `code-linting`
  → `cicd-wait-in-queue` → `cicd-test-container-build` → `cicd-import-tests`,
  `L0_Setup_Test_Data_And_Models`, `cicd-main-unit-tests`, `cicd-main-speech`
  → aggregate `Nemo_CICD_Test`. `approve-test-queue` releases queued runs, with
  `MAX_CONCURRENCY` defaulting to 1 for internal and external PRs.
- #16505 head `9de5c17166a6e995f92b6456e3e4c1568142e7a9` shows 142 check runs.
  Lanes: `Nemo_Linting_Test`, `Domain: speech|other`, `copyright-check / main`,
  `CodeQL`, `DCO`, `cicd-import-tests`, install tests on ubuntu amd/arm and
  macOS (Python 3.12), unit tests (`L0_Unit_Tests_*` CPU and GPU), many
  `L2_*` functional lanes, `SPEECHLM_*`, `Coverage (unit-test)`,
  `Coverage (e2e)`, `codecov/patch`, `Autobot review`, `CodeRabbit`
  (skipped), `release / ...` jobs, `Nemo_CICD_Test`, `main`.
- copy-pr-bot: auto-run needs GPG-signed commits, NVIDIA-NeMo org membership and
  at most 249 commits; otherwise the bot comments "requires additional
  validation" and a maintainer comments `/ok to test <sha>` (seen on every
  sampled outside PR: #16505 three times, #16337, #16415, #16330).
- Labels: `community-request` and `waiting-on-maintainers` come from the
  community bot; `Run e2e nightly` is read once by `pre-flight`; `skip-linting`
  and `skip-docs` bypass those checks. `no-fail-fast`, `force-run-all` and
  `force-run-speech-ci` also exist.
- Reviews: `.github/autobot/review-config.yml` runs an automatic comment-only
  review on every commit of a ready PR; `/review` (default Codex reviewer,
  `model=claude`, `mode=strict`) and `/review-approve` are maintainer commands;
  the `svcnvidia-nemo-ci` bot posts `nemo-ci-review-impact` reviews.
  `/claude review` is retired.
- Known failure on the base branch: `release / finalize / build-docs / Build
  docs` failed on `main` in October (`pynini` build on Python 3.14), as noted in
  #16337.

## Merged PR patterns

Sample: 200 most recently updated closed PRs (2026-10-06 to 2026-11-19), then
the merged outside-contributor PRs among them. Many "CONTRIBUTOR" rows are
NVIDIA staff or service accounts (`svcnvidia-nemo-ci` cherry picks, `svcnemo-autobot`);
only clearly outside authors are counted below.

- [#16415](https://github.com/NVIDIA-NeMo/Speech/pull/16415) `Fix _is_notebook()
  returning True outside notebooks`: one-line fix, merged in 7 days; `@albertz`
  said, after internal discussion, that no test was necessary and the author
  removed the one it had; maintainer `/ok to test` and `/review`.
- [#16337](https://github.com/NVIDIA-NeMo/Speech/pull/16337) `Remove unused
  bin_loss_scale from AlignerModel`: 25 days, merged by `@blisc`; the author
  pinged to ask a vetter to run CI, and the one red check was the base-branch
  docs build.
- [#16505](https://github.com/NVIDIA-NeMo/Speech/pull/16505) `fix(speechlm2): find
  vLLM 0.33's chat parser`: 17 days, +107/-12 across 2 files with a test; the
  author rebased with sign-off to remove an unsigned merge commit; three
  `/ok to test` runs; `/review` then `/review-approve`.
- [#16248](https://github.com/NVIDIA-NeMo/Speech/pull/16248) `fix(speechlm2): keep
  the early-interruption EOS token ...`: 53 days, +49/-2 with a test, two
  approvals, four `/ok to test` runs.
- [#16330](https://github.com/NVIDIA-NeMo/Speech/pull/16330) `fix(asr): keep CUDA
  graph decoder memory across empty_cache()`: 48 days, +402/-2 across 9 files,
  five commits, a changes-requested review for a torch 2.7.1 case, and many
  independent confirmations before merge; labelled for a `r3.1.0` cherry pick.
- [#16064](https://github.com/NVIDIA-NeMo/Speech/pull/16064) `Derive word-confidence
  boundaries from the decoded text itself`: 79 days, +609/-22, a
  changes-requested review, a dismissed review after fixes, and a regression
  test contributed by a third party (`@kzos`) that the author added.
- Outside merge delay in this sample: 7, 17, 25, 48, 53, 53 and 79 days (median 48).
  Merged outside PRs are fixes with tests; none was a new model or dependency.
- Open outside PRs: 19 by `NONE`-association authors in the first 100 open PRs,
  118 open PRs carry `waiting-on-maintainers`, and several authors have opened
  two to four PRs within a week (`Manjarly`, `sohailshk`, `0z5a`, `dundysm`).

## Closed-unmerged PR patterns

Of 200 recent closed PRs, 29 were closed unmerged; 8 were by authors with no
prior association. All 8 closures inspected (#16604, #16512, #16513, #16281,
#16210, #16147, #16076, #16334) were closed by the PR's own author, not by a
maintainer. #16604 and #16210 gave no reason. The rest:

- Duplicates: [#16512](https://github.com/NVIDIA-NeMo/Speech/pull/16512) (closed for
  #16501, "opened first"), [#16513](https://github.com/NVIDIA-NeMo/Speech/pull/16513)
  (duplicate of #16225), [#16281](https://github.com/NVIDIA-NeMo/Speech/pull/16281)
  (superseded by #16415).
- Process: [#16334](https://github.com/NVIDIA-NeMo/Speech/pull/16334) was closed
  "automatically by my DCO sign-off push, which accidentally rewrote the commit
  without its parent"; the change continued in #16397.
- Idle: [#16076](https://github.com/NVIDIA-NeMo/Speech/pull/16076) closed after
  about a month without review ("I'd rather keep my own queue tidy").
- Asked for evidence: [#16147](https://github.com/NVIDIA-NeMo/Speech/pull/16147)
  (mixed-precision cache-aware streaming) got a request from `@nithinraok` for
  LibriSpeech eval across three compute dtypes, then the author closed it.
- No maintainer closure with a stated reason was seen in the sample; unknown for
  the rest. The stale workflow exists, but its last PR activity was 2026-07-27.

## Rules for the project skill

- Search for duplicates by issue, phrase, function and path before coding;
  duplicates are the dominant outside failure.
- One narrow bug fix per PR with a regression test that fails without it.
- Verify DCO author and sign-off match on every commit, never rewrite published
  commits to add a sign-off, and fetch the remote head before pushing.
- Expect a maintainer `/ok to test <sha>` after the PR opens and after each
  push; batch fixes.
- Keep the outside route to bug fixes and small cleanups; leave features, model
  or dependency work, CI and shared-infrastructure changes to maintainers.
- No fork, push or comment without explicit run authority.

## Unknowns and refresh triggers

- Required status contexts and branch protection (admin only).
- Whether the contributor account is trusted by copy-pr-bot (org membership probe returned
  404) and whether the user's commits can be GPG-signed.
- Whether a numeric per-author PR cap exists upstream; none found.
- The stale-workflow's current behavior and whether `waiting-on-maintainers`
  PRs get a first response in a predictable time.
- Real validation commands: none was run (no clone, no GPU).
- Refresh on: repository rename or move, DCO or copy-pr-bot change, a new
  `/review` rubric, a Python or torch floor change, the first real contribution,
  or a maintainer policy statement about community PRs or AI assistance.
