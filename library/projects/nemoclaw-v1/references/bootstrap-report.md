# NemoClaw v1 adapter bootstrap

Checked 2026-10-06 America/Los_Angeles. Public repository: NVIDIA/NemoClaw,
Apache-2.0, default branch main, contribution target v1. Baseline v1 source
previously read at `99d4d98d840729e489c70cf9ed4de78e05a9708d`; refresh the head
before a contribution. This adapter has not yet qualified a real v1 PR.

## Observed authority and architecture

[AGENTS.md](https://github.com/NVIDIA/NemoClaw/blob/v1/AGENTS.md) requires a
failing behavioral test before implementation, cargo ci before pushing, Rust
native tooling/tests, no force-push, Conventional Commits PR titles, SPDX
headers, and preservation of unrelated resources. It separates authorization
for package/image publication and host changes.

[Scope](https://github.com/NVIDIA/NemoClaw/blob/v1/docs/design/scope.md),
[architecture](https://github.com/NVIDIA/NemoClaw/blob/v1/docs/design/architecture.md),
[runtime](https://github.com/NVIDIA/NemoClaw/blob/v1/docs/design/runtime.md), and
[Fabric management](https://github.com/NVIDIA/NemoClaw/blob/v1/docs/design/fabric-management.md)
establish SDK/provider/OpenTofu, sandbox, native agent and inference ownership.
The Rust workspace contains SDK, authoring, discovery, provider, CLI, runtime,
build, proxy and E2E crates. Read owners and callers for each change.

## Toolchain and gates

The [workspace](https://github.com/NVIDIA/NemoClaw/blob/v1/Cargo.toml) and
[versions](https://github.com/NVIDIA/NemoClaw/blob/v1/versions.json) establish
Rust/Cargo and pinned tools. Previously inspected pins included Rust 1.98.1,
OpenTofu 1.12.6, protoc 36.1 and nextest 0.9.144; these are provenance, not
permanent instructions. Use current source.

The live rust workflow read during this bootstrap runs cargo ci steps on
linux_arm64, linux_amd64, darwin_arm64 and windows_amd64. Image, documentation,
dependency and live Docker/kind/Brev workflows are separate. The dependency
workflow includes existing Python-helper checks; the native Rust tooling rule
does not justify deleting those fixtures. Documentation has conditional preview
and publication jobs, so availability differs from required validation.

Sources: [native workflow](https://github.com/NVIDIA/NemoClaw/blob/v1/.github/workflows/rust.yml),
[dependencies](https://github.com/NVIDIA/NemoClaw/blob/v1/.github/workflows/dependencies.yml),
[docs](https://github.com/NVIDIA/NemoClaw/blob/v1/.github/workflows/docs.yml), and
[testing guide](https://github.com/NVIDIA/NemoClaw/blob/v1/docs/contributing/testing.md).
Effective rulesets and review/signature requirements were not established for
an actual PR; resolve them before publication/readiness claims.

## Access, queue, and branch distinction

Authenticated gh reads of public metadata, v1 files, PRs and issues worked.
No publication or Git transport capability was exercised, and no write scope
or maintainer permission is claimed from successful reads.

The v1 [PR limit file](https://github.com/NVIDIA/NemoClaw/blob/v1/.github/pr-limits.json)
read during bootstrap specifies 10 for {{you.github}} and 5 by default. The shared
Starfighter registry currently configures 10 for NemoClaw. This is one repository
queue across main/v1, not an additional allowance. Recheck live limits and count
all authored-open PRs before writing.

Main's seven named contributor/maintainer routing skills were found on main,
not in the inspected v1 tree. v1 includes test-driven-development,
safe-refactoring, terminal-ux, test-desiderata-review and nemoclaw-user-guide.
Live branch instructions take precedence over older adapter commands.

## PR precedent and remaining qualification

Previously inspected v1 examples include merged
[#12317](https://github.com/NVIDIA/NemoClaw/pull/12317), gateway diagnostics, and
[#12450](https://github.com/NVIDIA/NemoClaw/pull/12450), runtime directory grants.
These demonstrate accepted focused fixes, not a universal review/signing rule.
Closed-unmerged records were observed, but closure reasons were not established;
do not classify them as rejected designs without comments or replacement evidence.

Local bootstrap verification covers Starfighter adapter validation, local links,
branch-adapter discovery isolation, and application checks. It does not prove
NemoClaw builds, deployment, readiness, inference, GPU support, or successful
publication. Qualify those boundaries during the first actual contribution.

## Discovery and refresh

Starfighter web discovery keys project identity by repository. A second normal
NemoClaw entry would replace the current dashboard adapter. The explicit
chat-only marker keeps this v1 adapter independently addressable by the chat
router without altering the dashboard or adding an all-project queue. Branch
cards and branch-aware web selection are not implemented by this bootstrap.

Refresh branch policy, workflow/ruleset changes, named skills, tool pins,
review findings, queue counts, and source ownership when new evidence arrives.
