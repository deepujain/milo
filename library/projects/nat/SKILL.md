---
name: nat
description: Bootstrap, contribute to, repair, and replenish NVIDIA/NeMo-Agent-Toolkit pull requests. Use for NeMo Agent Toolkit or NAT; AIQ Blueprint is a separate repository.
---

# NVIDIA NeMo Agent Toolkit Contribution Skill

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Canonical repository: https://github.com/NVIDIA/NeMo-Agent-Toolkit
Snapshot: 2026-09-17, develop at `013255a4dfdf6afe89e80729caba0b2c3bc9513d`.
Local checkout: `{{you.checkouts}}/nat`. Contributor: `{{you.github}}`.
Default base: `develop`. License: Apache-2.0. Python: >=3.11,<3.14.

Apply the [shared contribution protocol](../../references/contribution-quality.md),
[PR Repair output contract](../../references/sweep-output-contract.md),
and [queue policy](references/queue-policy.md).
Read the [bootstrap report](references/bootstrap-report.md) only when refreshing
this adapter or when a decision needs its source evidence.
Consult the [learning log](references/learning-log.md) when selecting work.
Focused core utility validation is verified on Python 3.12; broader integration
validation still requires the appropriate package test extras.

## Live contribution contract

Read current `AGENTS.md`, `skills/nat-user-rules/SKILL.md`,
`docs/source/resources/contributing/index.md`, `.github/pull_request_template.md`,
and the skill selected by the repository task-routing table before editing.
The root `CONTRIBUTING.md` points to the detailed guide.

- Target `develop`; use the upstream PR template and an issue reference.
- Read the complete issue body and comments before claiming work. Authors may
  already have a fix even when no assignee or linked PR appears.
- Search issue numbers, distinctive behavior/error phrases, and changed files
  across live PRs. Comment on a qualified issue before implementing, as the
  contribution guide requires. A claim comment is not permission to duplicate
  an implementation already announced by someone else.
- New features require a design discussion and team agreement. Provider-specific
  functionality normally belongs in a provider-owned plugin; do not assume a
  proposal is an invitation to add a core package.
- Sign off commits with the user's verified identity. Known workspace identity:
  `{{you.name}} <{{you.email}}>`. Verify Git author configuration before use.
  DCO is required; no separate cryptographic-signature requirement was found in
  the inspected contributor guide. Record remote verification truthfully.
- Preserve submodule contents and existing user changes. Do not update dependencies
  or lockfiles unless needed by the selected fix.
- In public prose use NVIDIA NeMo Agent Toolkit on first mention, then NeMo Agent
  Toolkit. Reserve `nat` for CLI, package, namespace, and technical identifiers.
- Follow `SECURITY.md` for vulnerability reporting; public issue creation is not
  the security-reporting channel.

## Architecture and edit ownership

- `packages/nvidia_nat_core/pyproject.toml` owns the `nat` console entry point:
  `nat.cli.main:run_cli`. Click command discovery and plugin entry points load
  optional CLI capabilities; an absent optional command can be a missing extra.
- `nat/runtime/loader.py` discovers plugins, loads YAML, and validates typed
  configuration. `nat/builder/workflow_builder.py` constructs components and a
  workflow. `nat/runtime/session.py` owns shared/per-user lifecycle; runner and
  function layers own execution and input/output conversion.
- Core lives in `packages/nvidia_nat_core/src/nat`; framework, serving, evaluator,
  observability, and storage integrations live in separate `packages/nvidia_nat_*`
  distributions sharing the namespace. Edit the package that owns the behavior.
- `nat.plugin_api` is the documented external authoring facade. Do not promote
  builder/runtime internals to public APIs merely to simplify tests or inspection.
- `nat.components`, `nat.front_ends`, `nat.cli`, and provider `nat.plugins`
  entry-point groups enable discovery. Discover `_type` values with
  `nat info components` before authoring YAML.
- Tests belong under the owning package's `tests/`. Runnable examples live under
  `examples/`; canonical documentation is `docs/source/`. UI content under
  `external/` is a Git submodule and read-only absent explicit user scope.
- Root and package `uv.lock` files are generated dependency artifacts; wheels,
  docs builds, and generated API output are not hand-edited source.

## Toolchain and validation

Use source manifests and CI scripts as command authority. The project uses uv,
setuptools/setuptools-scm, pytest, YAPF, Ruff, pre-commit, Vale, and Sphinx/MyST.
No repository-wide mandatory type-check job was observed in the current CI.
Read `.coderabbit.yaml` path instructions before editing tests: async tests are
automatically detected, so do not add `@pytest.mark.asyncio` decorators.

Contributor setup uses Git LFS and recursive submodules, then a supported Python
virtual environment and `uv sync --all-groups --extra most`. Some package extras
conflict; use `ci/scripts/run_tests.py` for package isolation and inspect its
arguments before a first run. Do not install the full stack for read-only triage.

Relevant commands from current upstream guidance:

```bash
uv run nat --help
uv run pytest packages/nvidia_nat_core
python ci/scripts/run_tests.py --project packages/<owning-package>
./ci/scripts/checks.sh
NAT_DISABLE_API_BUILD=1 make -C docs html
```

`checks.sh` runs pre-commit, copyright, documentation, and path checks. File-scoped
pre-commit is useful during iteration, but does not substitute for a required
broader gate. The root `.pytest.ini` names `tests`, while actual tests live under
packages; zero tests collected is not a passing validation. Run explicit package
paths or the package runner and report actual counts.

Use the real CLI, schema, server, dependency-resolution, or workflow boundary
for the changed behavior. Sphinx builds matter for Python docstrings too:
malformed RST in AutoAPI broke an otherwise tested accepted MCP fix.

## PR Repair categories (ordered)

Use these exact rows before the universal tail from the shared output contract:

1. **Contribution policy**: DCO, Branch Checker, Label Checker; category and
   breaking/non-breaking labels, valid base and sign-off.
2. **Static checks**: `CI Pipeline / Check` (pre-commit, copyright, Vale, paths).
3. **Package tests**: `CI Pipeline / Test` on amd64 and arm64, Python 3.11/3.12/3.13.
4. **Documentation and packaging**: `CI Pipeline / Documentation`,
   `CI Pipeline / Build Wheels`, `pr-builder / run`.
5. **Automated review**: CodeRabbit and each valid current-head finding.
6. **Runner authorization**: copy-pr-bot validation and maintainer `/ok to test`
   approval for the current revision; no CI rollup is not evidence of a pass.

Append Branch currency, Human review, RFR Status, RFM Status, Overall Status,
and Next Action Item exactly as defined by the shared contract.
RFR means a non-draft PR with relevant local proof and no contributor-owned
repair outstanding; external gates must still be explicit. RFM additionally
requires current required CI, labels, approved code-owner review, and resolved
blocking findings. These are adapter definitions, not upstream labels.

CI is push-triggered on `pull-request/**`, develop, main, and release branches.
External PR heads are mirrored only after vetting. Do not comment `/ok to test`
as a substitute for maintainer authority. The code-owner defaults to
`@nvidia/nat-developers`; root lockfile and dataset changes add dependency-owner
review. CodeRabbit success does not replace human approval.

## Access and refresh

The GitHub connector returned organization SAML denial on the bootstrap host;
authenticated `gh` succeeded outside its network sandbox. Public HTTPS clone
succeeded. Authenticated HTTPS fork push and PR creation were verified (see the learning log).
Contributor label updates were denied; request required labels from a maintainer.
Do not infer an authentication failure from a sandbox DNS error.

Refresh live contributor limits, issue ownership, open PRs, base SHA, checks,
and review state before each run and publication. Default target/cap is 5 unless
upstream imposes a lower limit. Refresh this profile after changes to packaging,
plugin contracts, supported Python versions, CI, or maintainer guidance.

Trigger phrases: `Warp Speed setup nat`, `Warp Speed repair nat`,
`Warp Speed launch nat`, `Warp Speed learn nat`, `Warp Speed status nat`, `Warp Speed train nat`,
and NeMo Agent Toolkit equivalents.
