# Gateway API learning log

## 2026-09-28 bootstrap

- [#5303](https://github.com/kubernetes-sigs/gateway-api/pull/5303): narrow
  generator repair with adjacent tests merged. Prefer source plus regression
  over unrelated generated churn.
- [#5292](https://github.com/kubernetes-sigs/gateway-api/pull/5292): mirror timeout
  aligned to the existing consistency budget. Preserve slow implementation
  tolerance rather than adding arbitrary waits.
- [#5289](https://github.com/kubernetes-sigs/gateway-api/pull/5289): maintainers
  questioned the need for native compilation of a browser-only WASM package.
  Establish a supported caller before fixing an incidental build invocation.
- [#4348](https://github.com/kubernetes-sigs/gateway-api/pull/4348): broken links,
  migration to Docsy and two months without updates preceded explicit closure.
  Validate rendered docs and use current paths.
- [#5231](https://github.com/kubernetes-sigs/gateway-api/pull/5231): explicitly
  replaced by #5297. Closure is not evidence that the underlying change was wrong.
- [#5182](https://github.com/kubernetes-sigs/gateway-api/pull/5182): skipped core
  TLSRoute passthrough failed claimed conformance; unanswered feedback led to
  closure. Do not equate partial execution with core conformance.

These are contribution-selection rules, not promises of review speed.
