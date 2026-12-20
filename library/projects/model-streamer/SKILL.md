---
name: model-streamer
description: Screen Model Streamer issues, trace Python and native streaming behavior, and verify fork PRs against the master branch rules.
---

# Model Streamer contribution skill

Canonical repository: https://github.com/dsx-ai-factory/model-streamer
Target branch: `master`
Milo E2E checks: Integration & strategies

Read the [command contract](../../references/commands.md), [queue policy](references/queue-policy.md)
and [shared contribution protocol](../../references/contribution-quality.md).
The [bootstrap report](references/bootstrap-report.md) records the 2026-12-19
snapshot and [lessons](references/learning-log.md) from upstream PRs. Refresh
`AGENTS.md`, `CONTRIBUTING.md`, `.github/` and the target branch rules through
authenticated `gh` before contribution work. Current registry settings govern
eligibility. Bootstrap alone enables no contribution work.

## Issue selection

- **Find the issue for a non-trivial change.** Trivial typos and small docs
  edits are exempt. Maintainers recommend a design PR before major changes.
  Check the bug, performance, feature, documentation or question form.
  Keep security reports private under `SECURITY.md`.
- **Check claims even on unassigned issues.** Read the body, comments,
  assignments, timeline and linked work. Search PRs across states by issue
  number, title fragments, error text and affected paths. Inspect actual
  diffs and replacement PRs. Skip overlapping work.
- **Confirm coordination before starting.** The local development guide asks
  contributors to comment on the issue. Surface any missing human claim or
  design discussion in the run report. Never send an automated community reply.

## Where to change behavior

- Start in `py/runai_model_streamer/runai_model_streamer/`. Follow
  `SafetensorsStreamer.stream_files` through header metadata and file or
  distributed requests to `get_tensors`. Test retained tensors across buffer
  reuse, especially with `owned=False` and distributed broadcasts.
- Match the `libstreamer/` ctypes declarations to
  `cpp/streamer/api/streamer/streamer.h` and `cpp/streamer/streamer.cc`.
  Keep native errors specific. Count one response per committed range,
  including zero-byte ranges. Check destination lifetime through teardown.
- Trace scheduling in `cpp/streamer/impl`, filesystem choices in `cpp/posix_io`,
  device writes in `cpp/device` and storage plugins in `cpp/{s3,gcs,azure}`.
  Keep provider details in the plugin. Check overlapping streamers, failed
  reads and shutdown before changing shared client or buffer ownership.
- Preserve Python, C and C++ interfaces, CLI flags, environment variables,
  package and artifact names. Avoid extra copies or blocking on the read path.
  Comment only on non-obvious constraints. Keep measurements in docs with
  hardware and date. Renovate generates `COPYRIGHT` and `NOTICE` from
  `attribution.json`. Leave generated files alone.

## Validation

Use [host limits](../../references/execution-guardrails.md) and start with
a regression at the changed boundary. Upstream uses Linux, the Docker
devcontainer (`make dev-shell`), Python 3.11, pip, GCC, C++17 and Bazel 7.6.1.
Prefer a focused test inside the matching native architecture. Record any
unrun checks and their limits.

| Boundary | Upstream checks from the repository root |
| --- | --- |
| Python | `make -C py/runai_model_streamer lint-parse` checks syntax. Use `make -C py/runai_model_streamer test-unit` for the mock. Use `test-unit-real` for actual I/O and `test-dist` for the two-rank path in the same directory. |
| C++ | `make -C cpp test_streamer` covers core. Choose `test_s3`, `test_gcs` or `test_azure` there for the affected provider. |
| Storage | `make test_strategies` exercises four reader configurations. For a matching plugin, wheel and local fake, use `make -C tests s3`, `make -C tests gcs` or `make -C tests azure`. |
| Packaging and full suite | `make build` produces native libraries and wheels. The contributor checklist calls for `make test`, including integration and strategies. Keep any missing full-suite evidence explicit. |
| GPU | `make gpu-unit-tests` tests the harness on CPU. For real CUDA use the [wheel and GPU procedure](references/bootstrap-report.md#live-validation). |
| Headers | Run `python3 .github/scripts/spdx_headers/test_spdx_headers.py` and `python3 .github/scripts/spdx_headers/spdx_headers.py` in a Git checkout. Inspect the holder before using any automatic header fix. |

## Preparing a contribution

Branch from fresh `upstream/master` with a descriptive name. Use the fork
of the contributor account as `origin`. Verify remotes before any authorized push.

DCO sign-off is required on every commit. Read `DCO` and use `git commit -s`
when creating or amending commits only if the contributor can certify them.
Preserve authors and existing trailers.
Check every commit with `git log --format='%h %(trailers:key=Signed-off-by,valueonly)' upstream/master..HEAD`.
Apply any separate signing requirements.

Preserve existing copyright lines and years. New source files need an SPDX
notice for the actual holder and the license identifier. When changing an
existing source file, add the holder's notice for the year of the first
change below prior notices and above the license line. Only trivial typo
fixes are exempt from this addition. Docs, configuration and data need no
header. NVIDIA contributors and maintainers must follow the IP review
process in `CONTRIBUTING.md`.

Prefer an imperative Conventional Commits PR title without a final period.
Mark breaking changes with `!`. Explain the change and why it is needed.
Use `Fixes` or `Closes` with the issue number for complete work and
`Relates to` for partial work. Keep tests and docs aligned with the scope.

## Readiness and check cycle

Refresh `gh api repos/dsx-ai-factory/model-streamer/rules/branches/master`
and the latest runs on the PR head. Report these groups in order before
the [shared readiness rows](../../references/sweep-output-contract.md).

1. **DCO and headers.** Required contexts are `DCO` and `Check SPDX headers`.
2. **Setup and images.** `Setup` resolves a published two-platform digest or
   triggers AMD64 and ARM64 devcontainer builds for image or workflow changes.
   Each build matrix waits for its own image. Check `Python parses` separately.
3. **Component builds.** Check core, S3, GCS and Azure on both x86_64 and
   aarch64. Each builds C++ and Python, then tests C++. Core also tests Python.
4. **Integration and packaging.** Both build matrices feed both
   `Integration & strategies` jobs and `Assemble packages` in parallel.
   Require the final `Test, Build & Push` context even if artifacts exist.
5. **Review.** Inspect CodeRabbit and Greptile findings and all threads.
   Master requires at least one approval and resolved review threads.
   New pushes dismiss stale approvals. Recheck the current head and base.

Fork workflows can require approval. Check for `action_required` on the
actual runs when jobs are missing. Record the need for an authorized
approver. No recurring flake or blanket rerun permission was established.
Diagnose the first failing dependency before an authorized rerun. PR edits
can restart the workflow and cancel an earlier attempt.

## Contributor settings and existing requests

Use the contributor name and email from the current Milo profile. Verify the Git author, commit signature and DCO sign-off on every commit. Use `git commit -S -s`. Omit AI attribution and generated trailers. If a required disclosure conflicts with these settings, hold publication for review.

Check existing claim threads in this order: [#485](https://github.com/dsx-ai-factory/model-streamer/issues/485). Check for earlier comments from the configured GitHub account on each issue. Read the existing plan and replies, check current assignments and competing PRs, and never repeat a claim. For #485, run the documented examples and check for overlap with other documentation PRs before publication. Continue screening other eligible code issues while waiting. Follow the live project rules and the cap in the registry.
