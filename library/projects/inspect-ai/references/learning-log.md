# Inspect AI learning log

## 2026-11-25: wire-format and replay regression tests

Sources: [repeated-text replay](https://github.com/UKGovernmentBEIS/inspect_ai/pull/5553#pullrequestreview-5422783959),
[production and legacy wire forms](https://github.com/UKGovernmentBEIS/inspect_ai/pull/5553#pullrequestreview-5450101380),
[parser negative control](https://github.com/UKGovernmentBEIS/inspect_ai/pull/5553#pullrequestreview-5911598351),
and the [PR validation](https://github.com/UKGovernmentBEIS/inspect_ai/pull/5553).

Classification: verified repair.

Observation: A helper fixture using single-wrapped markers missed the live
writer's double-wrapped form. Provider replay dropped repeated text within one
message; the regression needed to preserve that repetition while removing a
duplicate whole message. Disabling the parser's no-marker guard still left the
suite green, missing exact preservation of empty, newline-only, and
newline-padded input.

Adopted rule: For wire-format or parser changes, verify the production
writer-reader round trip and affected provider replay paths with a negative
control.

Next action: Use production output and assert exact text, state, and block
boundaries rather than relying on hand-built helper fixtures. Check that the
assertions fail on the old behavior or with the relevant guard disabled. The
adapter merges its generic regression and adjacent-suite bullets so those
checks remain in one place.
