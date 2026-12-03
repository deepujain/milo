# Gateway API bootstrap report

Snapshot: 2026-09-28 UTC (2026-09-27 local).
Canonical repository: https://github.com/kubernetes-sigs/gateway-api
Public GitHub repository, default branch `main`, Apache-2.0.
Inspected commit: `79a78350248f22fecabc8b3401a1b150b5dccac8`.

## Observed contribution contract

- [CONTRIBUTING](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/CONTRIBUTING.md) requires Kubernetes CLA and links
  CNCF conduct, developer guidance and AI policy.
- [AI policy](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/AI-POLICY.md) permits private analysis and assisted code
  with personal line-by-line human review. Human involvement, understanding,
  ownership and disclosure are required before submission. Descriptions must
  be human-written; AI-generated community replies and comment style rewrites
  are forbidden. No AI attribution trailers; GEPs generally AIL <=2.
- [Developer guide](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/site/content/en/contributing/devguide.md) requires
  discussion before unsolicited newcomer work; API changes likely need GEPs.
  Conformance updates require an issue and testing against an implementation
  before opening a PR; these may be submitted together.
- [Enhancement process](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/site/content/en/contributing/enhancement-requests.md)
  requires documented prior discussion for non-trivial enhancements.
- [PR template](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/.github/PULL_REQUEST_TEMPLATE.md): kind, concrete change
  explanation, linked issue, release-note block, AI disclosure/AIL.
- [OWNERS](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/OWNERS) and nested OWNERS control review. No separate numeric
  author maximum or mandatory DCO/signature requirement found. Local cap 1
  interprets the explicit small/one-change recommendation, not a hard upstream cap.
- [Security contacts](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/SECURITY_CONTACTS) directs reports to Kubernetes
  security, not listed individuals. [Code of conduct](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/code-of-conduct.md)
  delegates to Kubernetes community conduct. No AGENTS.md found in this checkout.

## GitHub access path and queue

Connected GitHub PR search succeeded. Authenticated `gh` REST reads succeeded
as {{you.github}} for repository, searches, PR details/files/reviews/comments and
external Prow configuration. HTTPS Git clone succeeded. No upstream mutation
was requested or attempted; fork push and CLA remain unverified. No device
login was needed. Starfighter's own adapter delivery is verified separately.

Author search found 0 historical/open Gateway API PRs by {{you.github}}. There were
70 open PRs in the bootstrap snapshot. Recent open work included #5308
TelemetryPolicy, #5294 dynamic request headers, #5271 pre-routing, #5307
agentgateway reports and #5305 navbar links. These areas need fresh overlap
inspection if selected. No issue was claimed or declared available; detailed
candidate body/comment/path screening is deferred to actual Launch.

## Architecture and ownership map

[README](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/README.md) identifies a SIG Network specification/CRD project,
not an implementation. [API definitions](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/apis/v1/gateway_types.go)
provide Kubernetes resources consumed by external controllers.
[Generation](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/hack/update-codegen.sh) transforms source definitions into
CRDs, OpenAPI, clients, apply configurations and deepcopies. Kubernetes stores
resources; an implementation owns reconciliation and the traffic data plane.
[Conformance](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/conformance) is a separate module that operates on a test
cluster and implementation. [tests](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/tests) holds schema/CEL/VAP validation.
[geps](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/geps) owns design proposals; [site](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/site) owns Hugo/Docsy docs;
[wasm](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/wasm) builds the browser wizard. This data-flow explanation is
synthesis of repository responsibilities, not a claim of an internal runtime server.

## Design, coding and testing conventions

The developer guide requires experimental markers for API additions and
field tombstones on removal. User godoc is concise; implementation details
use excludeFromCRD tags. [Style guide](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/site/content/en/contributing/style-guide.md)
uses Hugo shortcodes and version/channel callouts. Accepted repairs favor
small owning changes, adjacent tests where needed, and generated output
matching the source. Do not infer exemption from current policy from older PRs.

## Technology and toolchain map

[go.work](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/go.work) selects Go 1.26.8 across four modules;
[go.mod](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/go.mod) root minimum is 1.26.0. Go modules, Make and shell scripts
own builds. [Makefile](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/Makefile) is the command authority for generation,
race-enabled unit tests, fmt/vet, conformance and docs. Hugo 0.160.1, npm,
Python and Docker underpin docs; hosted versions come from netlify.toml.
[CRD workflow](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/.github/workflows/crd-validation.yml) runs standard and
experimental channels against Kubernetes 1.33 through 1.37 in this snapshot.
[KAL workflow](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/.github/workflows/kal.yml) builds a custom golangci API
linter and sets JS/WASM. [Docs workflow](https://github.com/kubernetes-sigs/gateway-api/blob/79a78350248f22fecabc8b3401a1b150b5dccac8/.github/workflows/verify-broken-links.yml)
runs make verify-docs. [External Prow configuration](https://github.com/kubernetes/test-infra/blob/master/config/jobs/kubernetes-sigs/gateway-api/gateway-api-config.yaml)
adds pull-gateway-api-verify and pull-gateway-api-test; both always run.
Current required status contexts must be refreshed on an actual PR.

## Merged PR patterns

| PR | Observed scope / review | Outcome |
| --- | --- | --- |
| [5303](https://github.com/kubernetes-sigs/gateway-api/pull/5303) | Generator source plus tests; robscott approval; template and ail/2 | Merged Sep 25, same day |
| [5292](https://github.com/kubernetes-sigs/gateway-api/pull/5292) | One mirror timeout helper; rationale for slow implementation consistency; snorwin approval and rikatz lgtm | Merged Sep 24, next day |
| [5299](https://github.com/kubernetes-sigs/gateway-api/pull/5299) | Istio report YAML plus reproduction README; rikatz approval/lgtm | Merged Sep 24, same day |
| [5287](https://github.com/kubernetes-sigs/gateway-api/pull/5287) | Experimental backend API, validation and generated artifacts tied to GEP-4894; multiple owner reviews | Merged Sep 25 after three days |

Fast samples do not predict a newcomer's review latency. Exact validation
claims vary; maintainer approval is not proof we ran their commands locally.

## Closed-unmerged PR patterns

| PR | Direct evidence / classification |
| --- | --- |
| [5231](https://github.com/kubernetes-sigs/gateway-api/pull/5231) | Author explicitly says replaced by #5297: superseded |
| [5289](https://github.com/kubernetes-sigs/gateway-api/pull/5289) | Inline maintainers question native build requirement for WASM-only caller: unsupported-scope concern; no standalone closure explanation |
| [4348](https://github.com/kubernetes-sigs/gateway-api/pull/4348) | Broken rendered links, Docsy migration request, explicit closure after two months without updates: stale/unaddressed feedback |
| [4711](https://github.com/kubernetes-sigs/gateway-api/pull/4711) | Stale/rotten notices, maintainer closes inviting updated report: outdated/stale report |
| [5182](https://github.com/kubernetes-sigs/gateway-api/pull/5182) | Maintainer rejects skipped core TLSRoute passthrough then closes after no answer: conformance proof gap and unanswered review |

## Environment proof, unknowns and refresh triggers

Local clone is at `{{you.checkouts}}/gateway-api`. Docker server reports
29.5.2. Go, Kind, kubectl and Hugo are absent from PATH; `GOTOOLCHAIN=local go
version` fails command-not-found. No Go test, docs rendering, CRD validation or
implementation conformance was run. Bootstrap delivers validated configuration,
not a contribution-ready environment. Recheck tool availability during first
work; do not install into or mutate an unspecified Kubernetes context.

CLA, upstream write authority, fork transport and actual branch required checks
remain unknown. Re-read live policy, manifests, ownership and queue before each
contribution; refresh after policy, docs layout, GEP lifecycle or CI changes.

## Rules adopted

Human-review and communication gate; one-PR local cap; discussion/GEP first;
implementation proof for conformance; generated source ownership; current
Hugo paths and rendered-link checks; classify superseded PRs accurately.
