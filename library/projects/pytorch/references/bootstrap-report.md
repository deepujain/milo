# PyTorch bootstrap refresh

Observed 2026-09-22 PDT (2026-09-23 UTC), upstream main `41d371030d5075f7da60831759bfff8041395f21`.
Canonical repository: https://github.com/pytorch/pytorch, public, main branch.
This refresh extends the existing contribution adapter rather than creating a
second skill. No new contribution was requested or opened.

## Sources and ownership

- [CONTRIBUTING](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/CONTRIBUTING.md): codebase map, Spin, test harness, documentation and contribution guidance.
- [AGENTS](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/AGENTS.md): exact human approval for public content, environment/build prerequisites, test conventions, lint and generated-file rules.
- [AI policy](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/AI_POLICY.md): human responsibility, disclosure/containment and no autonomous submissions.
- [Ultimate Guide](https://github.com/pytorch/pytorch/wiki/The-Ultimate-Guide-to-PyTorch-Contributions): actionable-issue requirement and source-build docs workflow.
- [Bot commands](https://github.com/pytorch/pytorch/wiki/Bot-commands), [PR checklist](https://github.com/pytorch/pytorch/wiki/Create-a-Pull-Request): CI, labels and maintainer merge controls.
- [pyproject](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/pyproject.toml), [README](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/README.md), [SECURITY](https://github.com/pytorch/pytorch/blob/41d371030d5075f7da60831759bfff8041395f21/SECURITY.md): build configuration, supported installation and private vulnerability reporting.

## Architecture and validation map

Observed from CONTRIBUTING and current files: `c10` contains shared runtime/core
primitives; `aten/src/ATen/native` owns native operators and backend variants;
`torch` is the Python frontend, while `torch/csrc` owns bindings, autograd and
native frontend/runtime layers. `torchgen` generates bindings from operator
schemas. `test` and `test/cpp` hold frontend/native regression tests; OpInfo and
ModuleInfo under `torch/testing/_internal` centralize shared operator/module
coverage. Python API calls reach native dispatch rather than being independently
implemented in each Python wrapper; trace the actual target path before adding
validation. Docs use Sphinx and source docstrings/notes.

The current contributor guide identifies C++20 and platform-specific compiler
requirements; CUDA build guidance names CUDA12.8+. The root manifest uses
setuptools/CMake-related build tooling, Spin and lintrunner for lint, and the
PyTorch TestCase/run_tests harness. Device-sensitive numerical tests use the
device-generic test machinery. `AGENTS.md` constrains actual builds to
`pip install -e . -v --no-build-isolation` after a known build configuration.
Commands are source-verified, not claims of an executed local build.

## Live examples and boundaries

The recent sample includes [#196374](https://github.com/pytorch/pytorch/pull/196374)
(main dependency update), [#194970](https://github.com/pytorch/pytorch/pull/194970)
and [#194963](https://github.com/pytorch/pytorch/pull/194963) (release/2.14).
Release fixes are not authority for mainline validation shortcuts.
Own [#188530](https://github.com/pytorch/pytorch/pull/188530) and
[#188529](https://github.com/pytorch/pytorch/pull/188529) are bot-landed despite
GitHub closed/null mergedAt: Merged labels and closure commit IDs corroborate
landing. Preserve this distinction in reporting.

Negative precedent remains source-backed: [#185397](https://github.com/pytorch/pytorch/pull/185397)
was already documented; [#185399](https://github.com/pytorch/pytorch/pull/185399)
concerned unsupported JIT Script; [#185709](https://github.com/pytorch/pytorch/pull/185709)
targeted a dead linkcheck; [#185710](https://github.com/pytorch/pytorch/pull/185710)
placed redundant validation above the native parser. [#182605](https://github.com/pytorch/pytorch/pull/182605)
ended with explicit AI-policy feedback. These do not authorize automated
reopening or reposting.

## Access and environment limits

Connected GitHub search and authenticated gh both returned12 authored open PRs.
All12 exact-head Actions inventories have BC Lint, Lint, pull and docs-build
completed action_required; only EasyCLA/Meta Internal-Only Changes Check are passing visible gates.
No docs artifacts exist; seven changed-page preview requests returned HTTP403.
A link-only Dr. CI comment is not completed validation. No current source change
or runtime test was needed for the inspected already-addressed review findings.
All12 patches apply cleanly to a fixture of current-main owning source files;
that is source compatibility proof only, not a PyTorch build or behavioral test.

The adapter's default local checkout was absent on this host. No build, full
submodules, GPU environment or new package installation was attempted. Source
and PR inspection are ready; executable contribution readiness remains unverified
until the user supplies/approves the environment and build configuration required
by upstream AGENTS. The existing configured cap20 is retained; this refresh did
not independently establish an upstream numeric cap from the opened policy pages.
