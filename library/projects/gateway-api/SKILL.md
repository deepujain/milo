---
name: gateway-api
description: Gateway API contribution guidance for kubernetes-sigs/gateway-api, including API generation, conformance, documentation, Prow checks, and its human participation requirements.
---

# Gateway API Contribution Skill

Canonical repository: https://github.com/kubernetes-sigs/gateway-api
Default branch: `main`. Local checkout: `/Users/dejain/nvidia/oss/gateway-api`.
Snapshot: 2026-09-28 UTC. Bootstrap analyzed; runtime validation remains unproven.

Read the live `AI-POLICY.md`, `CONTRIBUTING.md`,
`site/content/en/contributing/devguide.md`, applicable `OWNERS`, and PR template
before every contribution. This adapter follows the shared
[command contract](../../references/commands.md),
[contribution protocol](../../references/contribution-quality.md), and
[readiness output contract](../../references/sweep-output-contract.md).
Read the [queue policy](references/queue-policy.md) for publication limits and
[learning log](references/learning-log.md) for outcome lessons.
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.

## Publication and communication boundary

Upstream AI policy permits private analysis and assisted code preparation, but
requires the human contributor to be involved, understand the result, and
personally review every line, edit, and guarantee it before submission.
Complete authorized local implementation and validation first, then obtain
human review of the actual final diff before publishing. Earlier general
permission to contribute does not establish that review occurred.

The human must write issue and PR descriptions. Do not draft descriptions for
posting as human prose or generate review replies, even to improve tone.
AI-generated communication in community spaces and AI-assisted responses to
comments are prohibited. Private factual analysis for the user is allowed.
Preserve this boundary during Repair: fix locally, show exact changes and
review facts to the user, and leave community replies to them. Light editing
of human-authored text is permitted only within the current policy; comment
rewriting for style is explicitly prohibited.

Disclose AI assistance honestly using the PR template's AIL mechanism; never
claim ail/0 for assisted work. GEPs should generally stay at AIL 2 or below.
No AI co-author, co-signing, assisted-by or similar commit trailers. Large
AI-generated PRs and commit messages are prohibited. Keep commit messages
concise. Kubernetes CLA is required; do not claim the user's CLA is verified
until there is live evidence. No additional mandatory DCO or cryptographic
signing requirement was found in the inspected contribution documents.

## Issue selection and ownership

New contributors should discuss work before an unsolicited PR. Prefer an
existing, discussed `good first issue` or `help wanted` issue after inspecting
its comments, linked PRs, title/error searches and affected paths for overlap.
An issue where maintainers already agreed on the change counts as discussed, so a
PR for it is not unsolicited. No claim comment or assignment is required before
a PR. Do not post an AI-written claim or discussion request. The bug template scopes
this repository to specification, validation and conformance flaws; route
implementation-specific controller bugs to that implementation.

Changes under `apis/` or `apisx/` need discussion and probably a GEP. New features
use the GEP process; non-trivial enhancements need documented prior discussion
and maintainer acceptance. Do not invent new API semantics from a bug report.
For conformance updates, an issue and PR may be opened together, but the PR
must have been tested against at least one implementation and identify it.
A compile or mocked test cannot replace this requirement.

Read path-specific `OWNERS` for conformance, GEPs, and docs. Prow uses `/lgtm`
and `/approve`; outside contributors may need a member's `/ok-to-test`.
These commands describe upstream review state, not permission for this agent
to generate comments or self-approve. Security reports follow
https://kubernetes.io/security/ rather than public issues or direct contact
with names in `SECURITY_CONTACTS`.

## Architecture and edit boundaries

This repository owns API specifications, CRDs, client artifacts and conformance;
it is not a gateway controller implementation. Users apply resources to a
Kubernetes API server; separate implementations reconcile them and program
traffic. Conformance exercises those implementations through Kubernetes clients
and network requests. No standalone production server is owned here.

- `apis/`, `apisx/`: public and experimental Go API definitions and validation
  markers. Preserve compatibility and consult GEPs before changing semantics.
- `tools/`, `hack/`: generation and verification. Source definitions generate
  CRDs under `config/crd`, OpenAPI under `api/openapi-spec`, deepcopies,
  `applyconfiguration`, and clients under `pkg/client`. Regenerate instead of
  hand-editing generated outputs; inspect both standard and experimental channels.
- `conformance/`: separate Go module with tests, utilities, fixtures and reports.
  Keep test expectations aligned with the specification and implementation proof.
- `tests/`: separate module for CEL, CRD and VAP validation with envtest assets.
- `geps/`: proposal lifecycle; `site/content/en/`: Hugo/Docsy documentation;
  `wasm/`: browser controller wizard. Do not require native executable behavior
  from its non-WASM stub without an actual supported caller.

API additions start experimental with `<gateway:experimental>` markers.
Use tombstones for removed experimental field names as the developer guide
requires. Keep user-facing godoc concise; implementation-only detail belongs
inside `<gateway:util:excludeFromCRD>` tags to avoid exposing it in generated
CRDs and increasing resource size. Documentation uses the name “Gateway API”
and Hugo shortcodes, not the old `site-src` layout.

## Toolchain and validation

Read `go.work` before choosing Go: the snapshot selects 1.26.8 while root
`go.mod` declares 1.26.0. The workspace includes root, conformance, tests and tools.
Make exports `GOTOOLCHAIN` from `go.work`. Docker and BuildX support verification;
Kind and kubectl plus an installed implementation are needed for cluster proof.
Docs use Hugo 0.160.1 by the current Makefile, Node/npm and Python dependencies;
read `netlify.toml` for current hosted versions. Do not pin these snapshot values
when manifests change.

| Change / proof | Upstream command or source |
| --- | --- |
| Generation | `make generate`; inspect the resulting diff |
| Unit coverage | `make test` (race/coverage for APIs, conformance utilities and OpenAPI generator) |
| Focused generator | `go test ./tools/generator` in the Go workspace |
| Formatting / vet | `make fmt`, `make vet` |
| Full presubmit verification | `make verify` runs `hack/verify-all.sh -v` |
| CRD/CEL/VAP | `make CEL_TEST_K8S_VERSION=<matrix-version> CEL_TEST_CRD_CHANNEL=standard test.crds-validation`; repeat experimental and relevant live matrix versions |
| Real conformance | `make conformance CONFORMANCE_FLAGS='...'` with explicit test-cluster context and actual implementation |
| Build conformance binary | `make conformance-bin` (does not prove conformance) |
| Documentation | `make build-docs`, `make verify-docs`; inspect rendered pages or Netlify preview |
| API linter | Follow `.github/workflows/kal.yml`, including custom KAL build and JS/WASM environment |

Do not run `make crd`, install, or uninstall against an unspecified cluster.
Full verification can invoke Docker, downloads and generators; choose isolated
worktrees and match checks to the change. Bootstrap found no Go, Kind, kubectl
or Hugo on PATH; Docker daemon was available. No Go test, docs build or cluster
conformance is claimed passed. Provision missing tools during real work and
record implementation/version/flags/results before calling a patch ready.

## Ordered readiness checks

Use these project-owned categories before the shared RFR, RFM, Overall Status,
and Next Action Item tail: Human review and AI policy; Discussed scope / GEP;
CLA and identity; Generated artifacts and API compatibility; Focused tests;
Prow verify and test; CEL/CRD/VAP matrix; Kube API lint; Documentation build and
links; Implementation conformance; Owner review and current-head feedback;
Base integration. Mark contextual checks not applicable with evidence.
Read actual current-head statuses and checks, including Prow from
`kubernetes/test-infra/config/jobs/kubernetes-sigs/gateway-api`, not just Actions.
Missing member authorization is pending, not green. Learn records source-linked
lessons; Setup configures only; Launch must respect the human publication gate.
