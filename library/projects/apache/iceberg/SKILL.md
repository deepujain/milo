---
name: iceberg
description: Work on the Apache Iceberg Java implementation, table format and REST catalog specifications, engine integrations and documentation.
---

# Apache Iceberg

Canonical repository: https://github.com/apache/iceberg
Target branch: `main`

Follow the [command contract](../../../references/commands.md) and the current
[registry](../../../references/project-contribution-limits.md) through the
[queue policy](references/queue-policy.md). Bootstrap grants no contribution
authority. Check the [bootstrap evidence](references/bootstrap-report.md) and
[learning log](references/learning-log.md) against the live branch before work.
Use the [shared contribution protocol](../../../references/contribution-quality.md)
and [execution guardrails](../../../references/execution-guardrails.md).

## Human review and access

Read [AGENTS.md](https://github.com/apache/iceberg/blob/main/AGENTS.md) and the
[contribution guide](https://github.com/apache/iceberg/blob/main/site/docs/contribute.md)
first. Never open an issue-generated PR without a human in the loop. The human
author must personally review the change, understand it end to end, verify the
tests and explain assumptions. Never draft or send AI-generated replies to
review comments. Keep findings in Warp Speed for a human response.
AI-generated review comments need an accuracy review before posting.
No communication is implicit.

Use authenticated `gh` for GitHub reads. Verify the contributor account, the
upstream URL, base and fork ownership before any authorized contribution. With
pull-only upstream access, use a verified writable fork for a topic branch.
Inspect remote URLs instead of assuming remote names. Verify transport and
publication authority separately. Preserve required signing, sign-off and hooks.

## Issue selection

- **Check existing work first.** Read the issue, willingness to contribute,
  assignment, comments and linked PRs. Search open issues and PRs plus closed
  work by number, title phrase, error or symbol, and affected filenames.
  Inspect actual changed paths, including other engine versions and backports.
- **Find an Iceberg behavior to test.** Confirm the trigger on the target
  branch. Prefer one reproducible user-visible failure with a test in the
  owning module. Check the [triage guidance](https://github.com/apache/iceberg/blob/main/.agents/skills/triage-issues/SKILL.md).
- **Check design authority.** Get agreement before adding dependencies or
  promoting internals to public API. Explicit discussion is needed for
  `.asf.yaml`, `LICENSE`, `NOTICE` and `gradle/libs.versions.toml`. Check the
  [proposal and voting rules](references/bootstrap-report.md#governance-and-security)
  before specification or major design work.
- **Keep security reports private.** Apply the [threat model](https://github.com/apache/iceberg/blob/main/SECURITY-THREAT-MODEL.md)
  and [security policy](https://github.com/apache/iceberg/blob/main/site/docs/security.md).
  Record reproducible evidence privately for human handling.

## Implementation and tests

Keep public contracts in `api/`, engine-independent planning and commits in
`core/`, generic readers and deletes in `data/`, and engine behavior in the
matching version under `spark/` or `flink/`. Keep provider behavior behind
catalog and `FileIO` interfaces. Prefer package-private helpers. Give new
interface methods defaults. API breaks need an approved Revapi exception.

Keep scan refinements independent and close lazy iterables. Use
`TableMetadata.Builder` with serializable `MetadataUpdate` changes. Gate new
format behavior by version. Use `XxxParser.toJson/fromJson` with kebab-case
keys, omit absent optional fields and avoid Jackson annotations. Validate
public inputs with specific errors and preserve exception causes.

Write the behavioral test plan first. Use package-private JUnit 5 tests and
AssertJ, one behavior per method, without a new `test` prefix. Exercise the
failure and a valid neighboring case. Check exception type and message. Use
parameterized inputs and Awaitility where appropriate. Keep engine tests
focused on integration. Include Apache headers on new files.

## Local validation

Use the Gradle wrapper with JDK 17 or 21 and Docker for container tests.
Run Gradle checks serially. Show the regression on the base and the fix on
the candidate. A test that cannot compile on the base is inconclusive. Adapt
these examples to the changed modules and engine versions. Inspect the diff
after formatting and keep it focused.

```sh
./gradlew :iceberg-core:test --tests org.apache.iceberg.TestTableMetadata
./gradlew -DsparkVersions=4.1 :iceberg-spark:iceberg-spark-4.1_2.13:test --tests org.apache.iceberg.spark.source.TestSparkReaderDeletes
./gradlew spotlessApply
./gradlew spotlessCheck :iceberg-core:checkstyleMain :iceberg-core:checkstyleTest
./gradlew :iceberg-core:build
```

Before a PR, format, run both Checkstyle tasks and build and test each changed
module. Never submit uncompiled or untested code. For API changes use
`./gradlew revapi --rerun-tasks` with the relevant Git tags. Use
`dev/check-license` for Apache RAT. For docs run `make lint` and `make build`
in `site/`. For REST changes run `make install`, `make lint`, `make generate`
and `git diff --exit-code` in `open-api/` on the prepared revision. See the
[toolchain and CI map](references/bootstrap-report.md#toolchain-and-ci) for
scope, prerequisites and limits. These recipes await first-contribution proof.

## Commit and PR conventions

Describe what changed and why. For AI-authored commits include the upstream
`Generated-by:` token with the actual tool name in the commit message.
Keep that requirement separate from PR text. Verify the live template.

Use a `Module: Description` title. Write one paragraph under 120 words on
the problem, approach and non-obvious risks, plus the issue link and test
plan. Use a closing reference only when the change resolves the issue. Omit
section headings, emoji and diff summaries. Keep work in progress in draft.
Use the applicable [Iceberg review guidance](https://github.com/apache/iceberg/blob/main/.agents/skills/iceberg-review/SKILL.md)
and [shared review protocol](../../../skills/pr-review/SKILL.md).

## Readiness checks in order

Use the [readiness output contract](../../../references/sweep-output-contract.md)
and its shared tail. Resolve path filters, matrix entries and required checks
against the actual base and head. Independent workflows can run in parallel.

1. **Contribution and licensing** covers human review, issue and proposal
   gates, PR Title Check and Run License Check (`rat`).
2. **Java and compatibility** covers Java CI core tests, build checks,
   Javadoc, runtime dependencies and applicable API Binary Compatibility Checks.
3. **Integrations** covers applicable Spark, Flink, Hive, Kafka Connect and
   Delta Conversion CI jobs, including runtime and extension variants.
4. **Specifications and documentation** covers Open-API generation and
   Docs Build CI on Linux and macOS.
5. **Build and security** covers applicable Source Release CI, ASF Allowlist
   Check, CodeQL, zizmor and CVE Scan.
6. **Review and base** covers unresolved findings, mergeability, linear
   history, independent committer review and any API wait or specification vote.
   Distinguish review readiness from approval. Never infer merge authority.
