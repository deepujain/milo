# Workload Map learning log

## 2026-12-19 bootstrap

The contributor account had no PRs in the repository. These lessons come from
peer contributions. Recheck them when policy, CI or the owning code changes.

- **Verify both assignment and PR state.** [#868](https://github.com/dsx-ai-factory/workload-map/pull/868) extended the
  issue gate to maintainers. [#888](https://github.com/dsx-ai-factory/workload-map/pull/888#issuecomment-7824066232)
  linked the right issue but was closed for missing assignment. The
  [checks](https://github.com/dsx-ai-factory/workload-map/pull/888/checks) include a successful gate run. Read the actual
  outcome before treating a green job as permission to proceed.
- **Follow the current problem into shared code.** The [closing review](https://github.com/dsx-ai-factory/workload-map/pull/863#issuecomment-7779171824)
  on #863 broadened verifier-only validation to direct SDK callers.
  [#854](https://github.com/dsx-ai-factory/workload-map/issues/854) and [#876](https://github.com/dsx-ai-factory/workload-map/pull/876/files) show why a CLI fix
  alone would have left other callers exposed. Re-read scope after triage.
- **Search files as well as issue references.** [#887](https://github.com/dsx-ai-factory/workload-map/issues/887#issuecomment-7824218749)
  links closed [#888](https://github.com/dsx-ai-factory/workload-map/pull/888/files). Open [#836](https://github.com/dsx-ai-factory/workload-map/pull/836/files)
  also edits `dynamo_v1beta1.go`. Compare the affected selector and recorded
  states before calling this a duplicate or independent work.
- **Test across the browser boundary.** [#837](https://github.com/dsx-ai-factory/workload-map/pull/837) exercised Go,
  tagged WASM bindings and the TypeScript consumer. Reviewers questioned
  [single-component matching](https://github.com/dsx-ai-factory/workload-map/pull/837#discussion_r4928318168) and
  [timeout behavior in WASM](https://github.com/dsx-ai-factory/workload-map/pull/837#discussion_r4928318186).
  Check the actual execution environment and state the limits of cancellation.
