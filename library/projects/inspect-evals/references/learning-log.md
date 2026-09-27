# Inspect Evals learning log

## 2026-09-14 bootstrap and first sweep

- Source: [PR #2393](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2393). Lesson: when a deterministic default changes presented evaluation data, tests should pin a known record rather than compare two outputs produced by the same implementation. Record the task comparability and interface effects separately, then update the README and package changelogs.
- Source: [`.github/workflows/build.yml`](https://github.com/UKGovernmentBEIS/inspect_evals/blob/main/.github/workflows/build.yml) and [PR #2393](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2393). Lesson: a new fork head revokes `ok to test`, so `Trigger external tests` may be skipped after a push. Report the external suite as awaiting maintainer authorization rather than passed.
- Source: [PR #2133](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2133). Lesson: scorer or monitor behavior must remain supported by the benchmark methodology and research use case. A locally testable expansion can still be out of scope when it departs from the reference implementation.

## 2026-09-16 sweep

- Source: [PR #2334](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2334). Lesson: when tightening short-label or verdict parsing, pin both sides of the boundary. Negative adversarial cases prove the false positive is gone, while positive cases prove valid casing, punctuation, and whitespace still score correctly. State any newly rejected surrounding prose in the eval and package changelogs.
- Source: [PR #2322](https://github.com/UKGovernmentBEIS/inspect_evals/pull/2322). Lesson: validate the exact top-level command named in a cross-platform fix, not only the directly edited helper. Locale bugs hidden by Linux UTF-8 defaults need evidence from a non-UTF-8 environment or an equivalent real boundary, and contributor-tooling fixes still require changelog analysis.
