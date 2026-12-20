# Model Streamer bootstrap report

Snapshot: 2026-12-19 UTC, [master at `0127afda2d4d1e62c01fdefda128390b916339b8`](https://github.com/dsx-ai-factory/model-streamer/commit/0127afda2d4d1e62c01fdefda128390b916339b8)
Canonical repository: https://github.com/dsx-ai-factory/model-streamer

## Repository and access

[GitHub metadata](https://api.github.com/repos/dsx-ai-factory/model-streamer)
identified a public, active upstream with issues enabled, default branch
`master` and [Apache-2.0 license](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/LICENSE). Authenticated `gh` read the
branch, rules, tree, source archive, issues, PRs, reviews and workflow runs.
Inspected source text matched the pinned Git tree. The contributor account
had pull access only. No login repair was needed. Connector access, fork
existence, API writes and Git push transport remain untested. There was no
Git fetch, mutation or publication attempt.

## Observed contribution contract

- [CONTRIBUTING.md](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/CONTRIBUTING.md) welcomes fork contributions.
  Non-trivial work should have an issue before implementation. The
  [development guide](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/local-development.md#6-make-a-change) asks
  contributors to comment first. A design PR is recommended for major work.
  No mandatory approval label or numeric author limit was found.
- [Issue forms](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/.github/ISSUE_TEMPLATE) cover bugs, performance, features,
  docs and questions. Blank issues are disabled. Include the version,
  environment, reproduction and expected and actual behavior for bugs.
  Include hardware, storage and workload for performance. Redact credentials
  and private endpoints. Follow the [conduct policy](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/CODE_OF_CONDUCT.md)
  and keep vulnerabilities private via [NVIDIA PSIRT](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/SECURITY.md).
- [AGENTS.md](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/AGENTS.md) requires sign-off on every commit under
  [DCO 1.1](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/DCO). Preserve other authors and trailers. The contribution
  guide covers NVIDIA IP review, source headers, recommended titles, breaking
  change markers and full versus partial issue links. The [tree](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8)
  contained no PR template, separate governance or maintainer file, CODEOWNERS
  or PR limits file. No separate CLA or mandatory cryptographic signature
  appeared in the inspected guidance or branch rules.
- The [live master rules](https://api.github.com/repos/dsx-ai-factory/model-streamer/rules/branches/master)
  required `DCO`, `Check SPDX headers` and `Test, Build & Push`, one approving
  review and resolved threads. Stale reviews are dismissed on push. Extra
  approval for unattributed changes and linear history were enabled. Strict
  up-to-date status checks and code-owner review were off. Re-read these
  rules for the actual base. A behind count alone does not require a rebase.

## Architecture and ownership map

1. The [SDK exports](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/runai_model_streamer/__init__.py) include
   [SafetensorsStreamer](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/runai_model_streamer/safetensors_streamer/safetensors_streamer.py).
   It reads headers and prepares tensor metadata before yielding named PyTorch
   tensors. `ObjectStorageModel` coordinates local downloads using a sibling
   lock file and a `.runai_complete` sentinel. Check exceptions and partially
   populated destinations before trusting a cached result.
2. [FileStreamer](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/runai_model_streamer/file_streamer/file_streamer.py) submits ranges as
   buffers become available. [DistributedStreamer](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/runai_model_streamer/distributed_streamer/distributed_streamer.py)
   coordinates ranks and broadcasts. The [ownership contract](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/src/usage.md#tensor-ownership-owned)
   defaults to retained tensors. Borrowed views can be overwritten on the
   next iteration. Non-distributed device destinations always receive fresh
   allocations.
3. The [ctypes binding](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/runai_model_streamer/libstreamer/__init__.py) loads `libstreamer.so`
   or the `STREAMER_LIBRARY` override. The [C header](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/streamer/api/streamer/streamer.h#L96-L139)
   owns submission IDs, non-overlap, destination lifetime and response counts.
   The [C implementation](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/streamer/streamer.cc) translates native
   exceptions into response codes. Check both sides of the ABI when changing
   a signature or error.
4. The [engine](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/streamer/impl/streamer/streamer.cc) dispatches
   filesystem and object work. [POSIX readers](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/posix_io) probe
   io_uring and libaio. [Environment settings](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/src/env-vars.md)
   control strategy order, queue depth and concurrency. Confirm the reader
   that actually ran because the configured list can fall back to
   `sync_buffered`. [Device backends](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/device) include CUDA and a mock.
5. The [plugin wrapper](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/common/s3_wrapper/s3_wrapper.cc) loads
   [S3](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/s3), [GCS](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/gcs) and [Azure](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/azure)
   implementations. At this revision a streamer uses one service and one
   credential configuration. Same-service streamers can still interfere at
   shutdown. See the [usage guide](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/src/usage.md) and the open work below.

## Design, coding and testing conventions

Keep interfaces stable and explain only current invariants in code. Public
headers document contracts. Check integer bounds, buffer lifetimes, teardown
and error propagation across the language boundary. Both
[CodeRabbit](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.coderabbit.yaml) and [Greptile](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.greptile/config.json)
flag hot-path overhead and compatibility risks. They exclude generated
`COPYRIGHT` and `NOTICE` files. Change [attribution inputs](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/attribution.json)
when relevant and leave regeneration to Renovate. The [local hook](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.pre-commit-config.yaml)
can insert an NVIDIA header. Verify the actual rights holder first.

## Technology and toolchain map

- The [development guide](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/local-development.md) specifies Docker
  and native Linux builds. The container supplies GCC and Python 3.11.
  [Bazel 7.6.1](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/.bazelversion), [C++17 flags](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/.bazelrc)
  and [Bzlmod](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/MODULE.bazel) feed the [C++ Makefile](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/cpp/Makefile).
  Keep the native x86_64 and aarch64 `manylinux_2_28` baseline.
- [Setuptools](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/pyproject.toml) packages the
  built library. [setup.py](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/setup.py)
  requires torch 2.x and pins storage extras to the core version. The
  [test Makefile](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/py/runai_model_streamer/Makefile) uses pip, CPU
  torch 2.6 or newer, unittest, torchrun and compileall. The inspected PR
  jobs did not establish a separate formatter, type checker or docs build.
  Update [Markdown documentation](https://github.com/dsx-ai-factory/model-streamer/tree/0127afda2d4d1e62c01fdefda128390b916339b8/docs/src) with behavior changes.
- [PR CI](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/on-pr.yaml) runs on open, synchronize,
  reopen and edit. [SPDX](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/spdx-headers.yml) runs
  separately. For each platform and component, [build.yml](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/build.yml)
  invokes `make ci-build-cpp`, `make ci-build-python` and `make ci-test-cpp`.
  Core adds `make ci-test-python`. Integration calls `make ci-test-integration`.
  C++ and integration jobs set `BAZEL_TEST_FLAGS=--test_env=RUNAI_STREAMER_REQUIRE_IO_URING=1`.
  The [root Makefile](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/Makefile) defines the four strategy combinations.
- [Bundle assembly](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/assemble-bundle.yml) checks both
  platforms and the source archive. Its focused packaging check is
  `python3 -B -m unittest discover -s .github/scripts -p 'test_release.py' -v`.
  PR bundles contain eight wheels, two C++ SDK archives and checksums.
  [Release publication](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/on-release.yaml) is separate.
  See the [project skill](../SKILL.md#readiness-and-check-cycle) for job order.

## Live validation

For a focused native test, run
`bazel test "--config=$(uname -m)" //streamer/impl/streamer:streamer_test --test_output=errors`
from `cpp` in the matching devcontainer. The [CPU example](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/docs/local-development.md#4-stream-a-real-file-on-cpu)
builds the core, selects the real library and writes two small tensors with
`safetensors.torch.save_file`. Stream the file and compare names, values,
shapes and devices. A mock cannot demonstrate real reads. Backend tests use
SeaweedFS, fake-gcs-server and Azurite with matching plugins. No external
service is necessary for the CPU example.

For CUDA, use a matching commit and wheel architecture, Docker with NVIDIA
Container Toolkit and working `nvidia-smi`. The [GPU harness](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/tests/gpu/README.md)
takes `make gpu-dry-run WHEEL="$WHEEL"`, then `make gpu-test-1gpu WHEEL="$WHEEL"`
or `make gpu-test WHEEL="$WHEEL" GPUS=2` for distributed coverage.
The [scheduled or manual workflow](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/.github/workflows/nightly-gpu.yaml)
needs an upstream ref and write access for dispatch. A fork-only SHA needs
maintainer help for that route. No remote GPU host or budget was verified.
For throughput, check the imported build and model first, then compare the same
workload with [benchmarks/bench.py](https://github.com/dsx-ai-factory/model-streamer/blob/0127afda2d4d1e62c01fdefda128390b916339b8/benchmarks/README.md) on fixed hardware.

## Current contribution activity

The 2026-12-19 scan found [73 open issues](https://github.com/dsx-ai-factory/model-streamer/issues?q=is%3Aissue+is%3Aopen)
and [42 open PRs](https://github.com/dsx-ai-factory/model-streamer/pulls?q=is%3Apr+is%3Aopen). The contributor account
had no PRs across states. No issue was selected.

- [#465](https://github.com/dsx-ai-factory/model-streamer/issues/465#issuecomment-7849296405) was unassigned but claimed.
  Issue number and metadata searches found [#544](https://github.com/dsx-ai-factory/model-streamer/pull/544).
  Its files included `streamer_mock.py` even though a search for that
  filename missed the PR. On head `fdd802f1d0737afcec0040faca28e27f2e959120`,
  [build](https://github.com/dsx-ai-factory/model-streamer/actions/runs/50358549681) and [SPDX](https://github.com/dsx-ai-factory/model-streamer/actions/runs/50358268232)
  needed workflow approval. DCO and the review bots had succeeded.
- [#447](https://github.com/dsx-ai-factory/model-streamer/issues/447) superseded a narrower proposal. A search for
  `FinishedError` and the issue number found [#543](https://github.com/dsx-ai-factory/model-streamer/pull/543), which
  also addresses [#422](https://github.com/dsx-ai-factory/model-streamer/issues/422). Check the plugin ABI, client
  manager and backend tests together before considering parallel work.

## Merged PR patterns

The six sampled PRs ended with approval and no labels. Five came from forks.
They merged between about 43 minutes and 54 hours after opening. This sample
establishes no review deadline or required description template.

| Merged UTC | Evidence | What reviewers could verify |
| --- | --- | --- |
| Dec 16 | [#509](https://github.com/dsx-ai-factory/model-streamer/pull/509) and [#510](https://github.com/dsx-ai-factory/model-streamer/pull/510) | Both paired a focused change in `safetensors_streamer.py` with sibling tests. One preserved wildcards and sorted output. The other created missing parents without weakening the lock. |
| Dec 16 | [#512 review](https://github.com/dsx-ai-factory/model-streamer/pull/512#issuecomment-7782984379) | The reviewer checked the benchmark docs against real reader names and the scope of filesystem settings. The PR left pending tooling for a follow-up. |
| Dec 17 | [#508](https://github.com/dsx-ai-factory/model-streamer/pull/508) | The assigner change explained a concrete imbalance, bounded the difference in worker shares and reported `bazel test //streamer/...`. |
| Dec 17 | [#530](https://github.com/dsx-ai-factory/model-streamer/pull/530) and [review](https://github.com/dsx-ai-factory/model-streamer/pull/530#issuecomment-7786758833) | A metadata contract in `docs/src/usage.md` got a sibling test. The body separated mock, real-library and omitted checks. The reviewer called distributed ordering coverage optional. |
| Dec 17 | [#456](https://github.com/dsx-ai-factory/model-streamer/pull/456) | The wrapper and engine changes distinguished shared plugin libraries from per-streamer contexts. The body identified the remaining client-pool work separately. |

## Closed-unmerged PR patterns

- [#443, Dec 11](https://github.com/dsx-ai-factory/model-streamer/pull/443#issuecomment-7611724453) was withdrawn in
  favor of a fresh change restricted to `cpp/azure`. The closing comment
  does not identify a replacement number.
- [#442, Dec 9](https://github.com/dsx-ai-factory/model-streamer/pull/442#issuecomment-7545551918) was withdrawn for
  rework because distributed device broadcasts needed additional handling.
- [#432, Dec 7](https://github.com/dsx-ai-factory/model-streamer/pull/432) was explicitly opened as an alternative to
  [#431](https://github.com/dsx-ai-factory/model-streamer/pull/431), which merged. The author wanted only one to land.
- [#414, Dec 10](https://github.com/dsx-ai-factory/model-streamer/pull/414) proposed changing the benchmark default.
  The inspected discussion gave no clear closure reason. No policy follows.

## Rules for the project skill

The sample suggests keeping provider-specific changes local, testing a
preserved behavior alongside the reported failure and naming the actual
backend used for validation. Check distributed consumers before changing
buffer ownership. These are working inferences from the examples above.

## Unknowns and refresh triggers

Recheck rules, workflows, review feedback, active claims and the contributor
limit before future work. Refresh after branch, API, packaging or toolchain
changes. The native Linux build, storage services, GPU path, fork permissions
and PR gates remain to be exercised on the first authorized contribution.
Keep focused local results in the Warp Speed run receipt.
