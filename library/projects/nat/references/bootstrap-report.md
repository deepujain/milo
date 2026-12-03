# NVIDIA NeMo Agent Toolkit bootstrap report

Snapshot: 2026-09-17. Canonical repository: https://github.com/NVIDIA/NeMo-Agent-Toolkit
Default branch: develop. Inspected revision: `013255a4dfdf6afe89e80729caba0b2c3bc9513d`.
Public repository, Apache-2.0 ([license](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/LICENSE.md)).
NAT is not the separately configured NVIDIA-AI-Blueprints/aiq project.

## Observed contribution contract

The root [CONTRIBUTING.md](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/CONTRIBUTING.md)
points to the [detailed guide](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/docs/source/resources/contributing/index.md).
It requires issue-first work, a claim comment before coding, tests, license
headers, DCO sign-off, the PR template, and develop as the target branch.
New features require design discussion and agreement. No numeric author cap was
found in this guide, AGENTS.md, or the inspected .github policy files.
The configured Starfighter target/cap is 5, not an upstream assertion.

[AGENTS.md](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/AGENTS.md)
routes to flat skills under skills/. Read nat-user-rules first. Avoid unrelated
dependency, lockfile, and submodule changes. Public product naming is prescribed.
[SECURITY.md](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/SECURITY.md)
uses NVIDIA's private vulnerability reporting channel.
[CODEOWNERS](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/.github/CODEOWNERS)
requires NAT developers by default and dependency approvers for root lockfiles
and example datasets. No separate CLA or cryptographic signing mandate was
found in the inspected contributor guide; DCO is explicit.

## GitHub access path

Connected GitHub repository read returned organization SAML denial. The first
sandboxed CLI check could not resolve GitHub and misleadingly reported invalid
authentication. Outside that network sandbox, gh authenticated as {{you.github}} and
repository/issue/PR reads succeeded. No login or credential changes were needed.
Public HTTPS clone succeeded into {{you.checkouts}}/nat.
No fork, claim comment, PR creation, or push was needed in this run; mutation
permissions and fork push transport remain unverified, not failed.

## Architecture and ownership map

Observed source ownership:

- [Core package manifest](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/packages/nvidia_nat_core/pyproject.toml)
  registers nat.cli.main:run_cli and component/front-end/CLI entry-point groups.
  Optional packages add capabilities instead of all commands living in core.
- [Loader](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/packages/nvidia_nat_core/src/nat/runtime/loader.py)
  discovers registered configuration objects, reads YAML, and validates Config.
- [WorkflowBuilder](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/packages/nvidia_nat_core/src/nat/builder/workflow_builder.py)
  constructs providers/functions/groups and emits the configured workflow.
- [Session lifecycle](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/packages/nvidia_nat_core/src/nat/runtime/session.py)
  owns shared and per-user workflow creation/cleanup; runner and function objects
  execute calls and convert typed input/output. Provider integrations depend on
  these core contracts rather than core owning every framework implementation.
- Packages under packages/nvidia_nat_* share the nat namespace; package tests
  and package lockfiles are owned by each integration. Examples are separate
  installable projects. Docs/source owns canonical Sphinx/MyST content.
- [Plugin API](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/docs/source/extend/plugin-api.md)
  describes the external facade. Runtime exports are not automatically stable
  just because internal code imports them.
- YAML configuration is declarative input; session objects are runtime state.
  Persistence belongs to selected memory/object-store providers. UI is an
  external submodule. Locks, built wheels and generated API/docs are generated
  artifacts, not hand-authored sources.

Inference: independent fixes should usually stay within one owning distribution
and test its actual boundary. This is supported by the accepted package-scoped
fixes below, not an absolute prohibition on cross-package changes.

## Design, coding, and testing conventions

Use existing patterns; discover component names rather than inventing YAML.
Keep source/license headers and the project's YAPF/Ruff style. Dependency changes
need resolver/import proof when the failure is an environment incompatibility.
Schema changes need both advertised-schema assertions and real invalid/valid
input handling, as shown by review of PR 2134. Public API promotion requires
maintainer alignment, as shown by 2147 and 2148.

## Technology and toolchain map

Sources: [root manifest](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/pyproject.toml),
[checks](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/ci/scripts/checks.sh),
[test runner](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/ci/scripts/run_tests.py),
[CI](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/.github/workflows/ci_pipe.yml),
[pytest config](https://github.com/NVIDIA/NeMo-Agent-Toolkit/blob/develop/.pytest.ini).

- Python >=3.11,<3.14; uv; setuptools and setuptools-scm; editable local sources.
- YAPF 0.43.0, Ruff 0.15.0, pre-commit, license checks, Vale, custom path checks.
- pytest plus package-isolated run_tests.py. Root testpaths points at tests;
  use explicit package paths and never treat zero collected tests as passing.
- Sphinx/MyST documentation; NAT_DISABLE_API_BUILD=1 make -C docs html is a
  documented reduced build, not proof of full AutoAPI generation.
- CI uses Ubuntu containers with uv 0.9.28 and Python 3.11/3.12/3.13 across
  amd64/arm64. Check, Test, Documentation, Build Wheels, and pr-builder are
  observed gates. No universal type-check stage was observed.
- copy-pr-bot and maintainer /ok to test gate external fork CI. Label Checker,
  Branch Checker, DCO, CodeRabbit and human code-owner review are separate gates.

Environment proof: source clone, JSON policy queries, Python parsing, Starfighter
structural/receipt validation are exercised by this run. The default python3 is
3.14.7, outside the project's supported range, and uv is not on PATH in this
shell. No application dependency install or NAT tests were run because no source
change was selected. This profile does not claim the checkout is runtime-ready.
Provision supported Python/uv before the first actual code contribution.

## Merged PR patterns

A latest-12 merged sample included seven mechanical forward-merges and five
substantive changes (2216, 2209, 2208, 2206, 2200). Bot forward-merges were not
used as contributor templates. Deeper review inspected:

- [2209](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2209): dependency floor/
  ceiling and root/package/example locks, regression test, clean install and
  import/CLI smoke. dagardner-nv approved. Full CI gates were visible.
- [2134](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2134): MCP metadata and
  validation changes with package tests; CodeRabbit requested behavioral coverage;
  willkill07 requested a failing AutoAPI docstring repair, then approved/merged.
  Exact-head testing and docs mattered beyond the unit suite.
- [2208](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2208): example fix kept
  implementation, configuration and validation consistent.

## Closed-unmerged PR patterns

- [2214](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2214): contributor closed
  after original reporter pointed to an already prepared implementation in 2215.
- [2203](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2203),
  [2173](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2173), and
  [2171](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2171): maintainer explicitly
  closed as duplicates of 2191, 2094, and 2166.
- [2136](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2136): maintainer preferred
  broader coverage in 2134; not evidence that the reported bug was invalid.
- [2148](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2148): maintainer deferred
  runtime API promotion as unnecessary stabilization.
- [2147](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2147): discussion showed
  new filter accessors unnecessary and not authoritative; author closed.
- [2109](https://github.com/NVIDIA/NeMo-Agent-Toolkit/pull/2109): maintainer redirected
  example to NeMo-Agent-Toolkit-Examples despite reported validation.

## Rules for the project skill

Keep detailed overlap screening, package-boundary validation, AutoAPI awareness,
exact runner/label gates, and API/plugin placement guidance. Refresh evidence on
every run; rejected candidates are transient observations, not permanent rules.

## Unknowns and refresh triggers

Upstream numeric cap, first fork-push authority, and local application environment
remain unverified. Recheck live policy, issue ownership, base revision, CLI/plugin
shape, required checks, supported Python, and review precedent before writing.
