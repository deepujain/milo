---
name: nemo-fabric
description: Evidence-backed contribution guidance for NVIDIA NeMo Fabric, including restricted PR access, runtime and adapter boundaries, and cross-language validation.
---

# NVIDIA NeMo Fabric Contribution Skill

Canonical repository: https://github.com/NVIDIA/NeMo-Fabric

Snapshot: 2026-10-27, `main` at `07281a40ad9c147f35531551e5d33c162f49321c`.
This adapter is analyzed but provisional until a real contribution validates the
upstream development environment. Read the
[queue policy](references/queue-policy.md) and [learning log](references/learning-log.md).
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.
Follow the shared [command contract](../../references/commands.md),
[contribution protocol](../../references/contribution-quality.md), and
[readiness output contract](../../references/sweep-output-contract.md).
Bootstrap configures only; it grants no contribution or publication authority.
The project remains **untracked and hidden** by the prior user decision recorded
in the registry. This bootstrap refresh does not resume Repair, Launch or Train.

## Contribution and access gates

- Refresh upstream `AGENTS.md`, `CONTRIBUTING.md`, `.github/CODEOWNERS`, and
  `.agents/skills/README.md` before repository work. Use the relevant maintainer
  skill, including `validate-change` and `prepare-pr`; `skills/` is the separate
  exported integration tier. Do not mix the tiers.
- PR creation is restricted to approved `NeMo-Fabric-developers`. Do not infer
  membership from repository read access, NVIDIA employment, or token scopes.
  External contributors need a maintainer to adopt their issue/reproducer/design
  or patch description. General changes need the reviewer CODEOWNER group;
  documentation and attribution changes have specialized approvers.
- Use authenticated `gh` for GitHub reads and authorized writes. The bootstrap
  verified reads only, not membership or push transport. Never change credentials
  or publish without authorization. No AI-generated community replies in this run.
- DCO sign-off is required (`git commit -s`); cryptographic signing is not stated
  as a general requirement in the inspected policy. Use conventional commit
  titles, branch prefixes `chore/`, `feat/`, `fix/`, `docs/`, `test/`, `refactor/`,
  and names describing work rather than ticket IDs. Reserve `fix` for product bugs.
- For authorized future work, author and sign off as {{you.name}}
  <{{you.email}}>; GitHub login and fork owner are `{{you.github}}`.
  Resolve checkout paths under `{{you.checkouts}}` without assuming a
  NeMo-Fabric checkout exists. This bootstrap creates no commit or fork remote.
- Rebase onto current `main` before submission; during review add commits and
  do not force-push. Inspect the actual base for release work rather than moving
  a release fix to `main` automatically.
- Preserve the current PR template's Overview, reviewer starting point, related
  issues and both confirmation checkboxes; add Details and Validation as the
  `prepare-pr` skill requires. Never check a confirmation that cannot be made.
- Source files require SPDX headers. Report vulnerabilities through `SECURITY.md`'s
  private NVIDIA channel, never public GitHub issues or PRs.

## Architecture and ownership

- `crates/fabric-core/` owns configuration validation, descriptor discovery,
  run planning, schema and normalized execution contracts, and runtime helpers.
  `crates/fabric-cli/` exposes CLI/scaffolding; `crates/fabric-python/` is the PyO3 bridge.
- `environment-providers/openshell/` is the fourth Rust workspace member and
  optional host provider. Core's private `environment.rs` boundary exchanges JSON
  over stdio with it; sandbox task commands use `fabric-agent-ctl` and the Python
  runtime server. Keep sandbox identity, unknown outcomes, task POSIX paths and
  host artifact destinations distinct. The inspected provider documents Linux-only
  qualification with OpenShell 0.1.2; this is not a public provider ABI.
- `sdk/python/nemo-fabric-runtime/src/nemo_fabric/` owns Python lifecycle and
  integrations. Consumers create stateful runtimes through `Fabric.start_runtime()`;
  `Runtime` serializes invocations and preserves adapter state, with explicit cleanup.
- `adapters/python/` and `adapters/typescript/` translate the normalized contract
  to harness behavior. Keep harness-specific logic there. Descriptors and target
  files define discovery and capabilities; shared helpers have their own packages.
- `adapter-contract/python/`, `adapter-contract/typescript/`, and `schemas/` are
  synchronized public representations. Generate TypeScript declarations instead
  of hand editing; preserve wire `snake_case` and the contract package's lack
  of production dependencies.
- `tests/{python,adapters,integrations,e2e,scripts}/` and crate tests own focused
  proof; `docs/`, `fern/`, examples and integration skills must track public changes.
  Descriptor changes also require matching packaged catalog metadata and capability tests.

## Toolchain and validation

Read current `justfile` and `.agents/skills/validate-change/SKILL.md` before running
commands. The inspected toolchain uses stable Rust (edition 2024), Python >=3.11,
uv workspaces, Node >=20.18.3/npm, and just >=1.50.0. TypeScript adapter CI uses
Node 22.19.0 and 24; OpenCode CI additionally installs Bun 1.4.2.

| Changed surface | Source-prescribed validation |
| --- | --- |
| Rust | `cargo fmt --all -- --check`; `just test-rust` |
| OpenShell provider | `just build-openshell-provider`; affected Rust tests and task/server tests; verify identity, deadline and artifact behavior |
| Python or Python adapter | Focused pytest, then `just test-python` |
| Shared core or public schema | Rust, Python and TypeScript suites; review schema and binding parity |
| PyO3 or package metadata | `just build-python`; `cargo check -p fabric-python --locked` |
| TypeScript | `just test-typescript` (contract and adapter lanes) |
| Docs site / generated API references | `just docs`; update dependent docs and skills |
| Dependencies | License diff, corresponding attribution hooks, package/audit checks |

`just test-rust` runs `cargo test --workspace --locked`, including the provider.
`just schemas` regenerates snapshots; `just generate-typescript-contract`
regenerates TypeScript bindings. For manifest/lockfile edits, the validation skill
prescribes `uv run --no-project python scripts/licensing/license_diff.py --base-ref origin/main`
and the affected `attributions-rust`, `attributions-python` or `attributions-node`
hooks. Confirm package-specific dependency rules; zero production dependencies
applies to the TypeScript contract, not every harness adapter.

Source setup includes a local venv, `just install-hermes-agent`,
`uv sync --all-groups --all-extras`, and `just no_uv=true build-all`.
Hermes setup retrieves another repository: do not execute it when scope permits
only NeMo-Fabric. Review dependency installation scope before executing setup.
The optional OpenShell provider also uses an external SDK; do not fetch or inspect
another source repository during a NeMo-Fabric-only bootstrap.
Use `no_uv=true` only when the environment is already synchronized.
Run `git diff --check`; CI pre-commit uses
`uv run --no-sync pre-commit run --all-files --show-diff-on-failure` after setup.

## Issue selection

- Verify developer access or an authorized maintainer-adoption route before promising a PR.
- Read issue bodies/comments and search open PRs by issue, title, errors and paths before claiming work.
- Check main and release branches for an existing fix before proposing a backport.
- Keep dependency exceptions narrowly scoped, tested, and linked to removal work.
- Recheck current Relay, Harbor and adapter work for overlap; the bootstrap selected no issue.
- Recheck the active software-provenance stack, runtime health-check series and
  usage/reporting work before selecting an overlapping change. Closed PRs #483 and
  #484 were folded into #489; follow replacement links before reviving work.

## Ordered readiness categories

Derive applicability and required status from the current head and repository rules;
workflow presence alone is not proof of branch-protection requirements.

1. **Local validation**: affected language tests, formatting, generated contracts,
   docs and license/attribution proof, with omitted checks explicit.
2. **Hosted validation**: Pre-commit, Rust, Python, TypeScript, wheel/license checks,
   applicable Relay/Hermes compatibility and OpenCode/Cline/Qwen E2E lanes, and
   Fern docs jobs on the current head. Python CI covers 3.11 through 3.14; inspect
   current platform matrices and conditional jobs rather than treating skips as passes.
3. **NVSkills validation**: inspect `Request NVSkills CI` and its resulting
   current-head checks/signatures. Missing or unauthorized execution is not success.
   The local workflow delegates to `NVIDIA/skills`; its external implementation
   was not inspected in this repository-only bootstrap. CodeRabbit review is
   observed in PR history; determine actual required gates from live rules.
4. **Contribution and review**: approved developer access, DCO, accurate template,
   resolved findings, required CODEOWNER approval, compatible base and no merge hold.
   `DO NOT MERGE` deliberately fails its label check while applied.

Append the shared RFR, RFM, Overall Status and Next Action Item rows for PR reports.
Bootstrap does not establish RFR, merge readiness, or permission to run CI dispatch.
