# PyTorch detailed lessons

Moved from the project adapter. Each section names when to read it.

## Implementation lessons

Read when implementing compiler/backend fixes, argument validation, `nn`
tests, optimizer tests, stale-PR revivals, cleanup, config knobs, or
workflow/release generation changes.

- For compiler/backend fixes, write down the exact failure mode before coding: bad device guard, overflow width, stale graph-pool storage, missing include, unsupported dtype, etc. Maintainer PRs that merge quickly usually make the invariant and affected fast path obvious.
- For C++ argument validation, reviewers prefer explicit local `TORCH_CHECK` guards with the offending argument name when that produces clearer user errors than a generic helper failure. Preserve sibling-file style, but do not hide the reviewed error path behind broad conversions such as `safe_downcast` if the requested behavior is an intentional public error message.
- For `nn.Module` argument/error behavior covered by `ModuleInfo`, prefer adding `module_error_inputs_func` cases in `torch/testing/_internal/common_modules.py` over one-off `test/test_nn.py` methods. For `torch.nn.functional.*` behavior covered by an existing `OpInfo`, prefer its `error_inputs_func` in `torch/testing/_internal/common_methods_invocations.py`. Reviewers may ask for OpInfo/ModuleInfo error inputs so shared tests cover the behavior consistently; move coverage to the requested shared table instead of keeping duplicate bespoke tests.
- For optimizer hook-order tests, exercise real `optimizer.step(...)` calls with closures instead of patching optimizer `step`. If an optimizer may call the closure multiple times, record the marker once per outer `step()` call so LBFGS-style behavior does not overcount. Use explicit first/second closure markers rather than optimizer `id()` bookkeeping.
- When reviving a stale but otherwise viable PR, apply every reviewer comment from the stale PR before opening the new one. For example, if a reviewer rejected promotion or a global helper edit, use the narrower local dispatch/helper pattern instead of repeating the old patch.
- Treat closed-unmerged stale PRs with maintainer approval as useful prior art, not automatic rejection. If the linked issue is still `actionable`, no active duplicate exists, and the old closure was CI timeout/staleness rather than design disagreement, revive the minimal patch after re-reading current `main` and carrying forward the reviewer-approved scope.
- For maintainer-directed mechanical cleanup, keep each PR small enough to review quickly, preserve exception type compatibility when requested, and avoid changing runtime behavior unless the issue explicitly asks for it.
- Preserve the common path when adding guards. Recent backend fixes often add checks only around the exceptional path (for example mismatched devices, non-current devices, or overflow-prone indexing) and leave the normal path direct.
- If adding a config knob, environment behavior, or user-visible fallback, document the default, why it is off/on, and what stale/error message points users toward it. Pair user-facing compiler behavior changes with docs when nearby maintainer PRs do.
- If touching workflow/release/build generation files, identify the script that produced the changes and run the exact generator/linter. Report any warnings as pre-existing only when you verified they were pre-existing.
- For docs about behavior, verify the claim from implementation/source paths yourself. Reviewer-invoked bots can help, but do not rely on them as the first proof.
- When rejecting an alternative for performance or compatibility reasons, mention the concrete evidence. Maintainer PRs often explain why an unconditional guard, broader accepted type, or behavior-changing helper was avoided.
- For platform-specific fixes, validate on that platform when possible. If not, provide honest focused evidence and ask maintainers/CI to confirm the backend-specific path.

## Validation lessons

Read when validating hook/callback, backend/device, sparse-checkout, or lint
work, or when full tests fail.

- Prefer focused commands that reviewers can map to changed files, for example one `python test/...py TestClass.test_name -v` or `pytest ... -k exact_case -v` plus `spin quicklint` or `git diff --check`.
- For hook-order or callback tests, validation should prove the real callback path ran. Avoid tests that only prove a mocked method was patched in the desired order.
- For backend/compiler fixes, include the relevant backend/module CI label in the evidence trail and note whether local hardware coverage was available.
- For device/backend bugs, include at least one regression that exercises the failing backend path or a clear reason local hardware could not run it. Prefer tests in existing backend files such as `test/inductor/*`, `test/xpu/*`, `test/test_transformers.py`, or the subsystem's nearest test file.
- If the local sparse checkout or dependency set blocks runtime tests, say so precisely and still run static checks (`git diff --check`, `py_compile`, targeted `rg`, C++ source inspection). Do not imply a test passed when it only failed before importing the local `torch`.
- PyTorch may require a newer `ruff` than the host has. If `ruff` cannot parse the current config, report the version/config limitation and use source-level checks for a narrow cleanup instead of inventing lint results.
- If full tests fail for unrelated reasons, identify the failing tests, compare with trunk/HUD if possible, and still run focused validation for your code path.

## Docs evidence

Read for any docs PR, docs-preview check, or reviewer screenshot request.

- Prefer the Dr. CI docs-preview URL once available.
- Open the preview before claiming evidence. S3/XML `NoSuchKey`, GitHub 404, or a generic landing page is not a valid rendered-doc screenshot.
- If the public preview is missing but `linux-docs` passed, download the `docs-preview-*` artifact from the Actions run and render the changed HTML page locally.
- If workflows are still `action_required`, only fork-safe checks ran, or no docs artifact exists, do not fabricate a preview screenshot. Leave or draft a concise note that maintainer workflow approval/docs CI is needed before a true screenshot can be captured.
- Save a screenshot of the relevant generated page or docs section. Reviewers often prefer seeing the rendered docs, not only source diffs.
- If programmatic upload is not available, give the user the local PNG path and a short upload-ready caption.
- For docs PRs, check both Dr. CI docs-preview links and Actions artifacts. If a reviewer asks for a screenshot, provide the rendered page directly; if only the artifact is available, say which artifact/page was rendered.
- For docs PR sweeps, first re-check current rendered docs/source so the PR is not duplicating content already present on `main`. Then verify the docs-preview URL and prepare screenshots for each open docs PR whose preview/artifact exists. Put them in a clearly named local folder (`pytorch-pr-screenshots/PR_NUMBER-brief-name.png`). For PRs with no docs-build artifact or `NoSuchKey` previews, do not ping for review yet; ask for workflow/docs-build approval and record the changed page that needs a screenshot once CI produces it.

## Nontrivial bug-fix PR body

Read when writing the body for a nontrivial bug fix. Prefer the maintainer-style shape:

```markdown
Summary:
- User-visible failure or regression, with issue/repro.
- Root cause, naming the exact path/invariant that broke.
- Fix, including why the common path, fallback behavior, or BC behavior is preserved.

Test Plan:
- `exact focused command` - result
- `exact lint/generation command` - result, including verified pre-existing warnings if any
```

For cherry-picks, include the original PR and commit; for normal contributor PRs, do not use a body that only points somewhere else for the explanation.

## CI and bot interpretation

Read when a PR shows SEV noise, closed-vs-merged ambiguity, workflow drift,
`DIRTY` merge state, a `Stale` label, a bot rebase, or needs `ciflow/*` labels.

- **Active SEV:** note it if it explains CI noise.
- **Closed vs merged:** PyTorchBot may land a PR and close it with a `Merged` label even when GitHub's `mergedAt` is empty. For postmortems, distinguish true closed-unmerged PRs from bot-landed PRs using labels, bot comments, and the landed commit.
- **Workflow-file changes:** CI may use workflow definitions from the PR/main merge result while tests use PR head. Rebase when workflow drift causes impossible failures.
- **Dirty merge state:** if `mergeStateStatus` is `DIRTY`, rebase the PR branch on current `upstream/main` before asking for review. Resolve adjacent-test conflicts by preserving both upstream additions and the PR's focused regression coverage, then force-push with lease and post one short validation note.
- **Stale label:** non-writer contributors may not have permission to remove PyTorch's `Stale` label directly. First check whether the PR has a real refresh action: unresolved review, stale PR body, dirty branch, missing rendered docs evidence, or new CI signal. If there is no code/body/evidence update to make, do not spam an autogenerated keepalive. Report the stale label as a maintainer/human-follow-up blocker and provide a short human-owned note the contributor can post or send to a maintainer.
- **Bot rebase:** PyTorchBot may rebase onto `viable/strict`. After that, pull the rebased branch before further edits and do not assume local branch state still matches the PR.
- Compiler/backend changes often trigger broad build/test matrices. A tiny diff can still run hundreds of jobs; do not infer relevance from diff size alone.

Relevant `ciflow/*` labels:

- `ciflow/trunk` - broad trunk jobs, automatically added by merge command
- `ciflow/periodic` - expensive periodic jobs
- `ciflow/inductor` - Inductor workflows, often autolabeled for compiler files
- `ciflow/slow` - slow tests
- backend-specific labels such as `ciflow/cuda`, `ciflow/rocm`, `ciflow/mps`, `ciflow/xpu`, and `ciflow/docs` when relevant
- `keep-going` - continue after first test failure

## Closed-unmerged repair

Read when an audit finds a closed-unmerged pattern on an open PR.

If the audit hits a closed-unmerged pattern, do not ping reviewers as if the PR only needs attention. Either close it with a concise reason, revise it to the maintainer-supported layer, or ask for direction only when the issue remains real and the old closure reason no longer applies.

## Push transport

Read when `gh auth status`, an HTTPS push, or another GitHub transport fails.

GitHub access is transport-specific: the Codex GitHub connector, `gh` CLI token,
HTTPS credential helper, and SSH agent can have different authentication state.
Do not treat a failed `gh auth status` or HTTPS push as proof that publishing is
unavailable. When a connected GitHub integration is available, use it for live
PR inspection and metadata.

## Fresh clone

Read when the default local clone is missing.

```bash
mkdir -p {{you.checkouts}}/worktrees/pytorch
cd {{you.checkouts}}/worktrees/pytorch
git clone git@github.com:{{you.github}}/pytorch.git pytorch
cd {{you.checkouts}}/worktrees/pytorch/pytorch
git remote add upstream https://github.com/pytorch/pytorch.git
git fetch upstream
git submodule update --init --recursive
python -m pip install --group dev
python -m pip install --no-build-isolation -v -e .
```

## Bot commands

Read before drafting a PyTorchBot comment. Each comment still needs exact-content approval. Exception: `@pytorchbot merge` is pre-approved for PRs that meet the SKILL merge rule.

```text
@pytorchbot drci
@pytorchbot rebase
@pytorchbot fix-lint
@pytorchbot label "topic: not user facing"
@pytorchbot label "release notes: inductor"
@pytorchbot label "topic: docs"
@pytorchbot label "ciflow/inductor"
```
