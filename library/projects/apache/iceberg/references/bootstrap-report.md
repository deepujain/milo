# Apache Iceberg bootstrap report

Snapshot: 2026-12-14 UTC, [`main` at `a1a5e6dd72dc`](https://github.com/apache/iceberg/commit/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf)
Canonical repository: https://github.com/apache/iceberg

## Access and contribution contract

This public [Apache-2.0](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/LICENSE) repository hosts the Java reference
implementation and format specifications. Authenticated `gh` REST and GraphQL
reads resolved the upstream, commit, tree, source blobs, issues, PRs, reviews
and check names. The contributor account had pull access without push,
triage, maintain or admin rights. Fork ownership and Git transport remain
unverified. No connector, credential change, device login, branch operation
or external write was used.

[CONTRIBUTING.md](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/CONTRIBUTING.md) points to the
[project guide](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/contribute.md). GitHub hosts issues and PRs.
The [issue forms](https://github.com/apache/iceberg/tree/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/ISSUE_TEMPLATE) cover bugs, improvements,
questions and proposals. Inspect engine, version, reproduction and willingness
to contribute. The tree contained no repository PR template or
`.github/pr-limits.json`. No numeric per-author cap, universal assignment
rule, mandatory DCO, signed-commit rule or ordinary PR CLA step was identified
in the reviewed files. Recheck live requirements before contributing.

[Agent instructions](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/AGENTS.md#pr--commit-conventions) require human
involvement for issue-generated PRs, a minimal change, a short description,
an issue link and a behavioral test plan. The [AI rules](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/AGENTS.md#ai-generated-contributions)
require a `Generated-by:` token naming the tool in commits authored with
generative AI. They prohibit generating replies to review comments and require
accuracy review of generated review comments. The author owns the design,
verification, uncertainties and licensing. See the [adapter](../SKILL.md)
for the working checklist.

## Governance and security

- The [community guide](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/community.md) links the ASF Code of
  Conduct and describes committer and project management committee (PMC)
  responsibilities. The [repository configuration](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.asf.yaml) specifies
  one approving review and linear history on `main`. Live branch enforcement
  remains unverified.
- The [merge guide](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/contribute.md#merging-pull-requests) normally
  calls for a knowledgeable non-author committer and resolution of review
  feedback. It recommends waiting at least 24 hours for public API additions.
- Functional or behavioral specification changes need an
  [Iceberg improvement proposal](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/contribute.md#apache-iceberg-improvement-proposals)
  before merge. Check for the proposal issue, design document, developer-list
  discussion and vote with three positive PMC votes and no lazy consensus.
  Other changes in `format/` or `open-api/rest-catalog*` need a vote unless
  covered by a proposal or exempt as grammar, spelling or minor formatting.
  Independent draft specs follow the guide's notice and final vote process.
- Use the [threat model](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/SECURITY-THREAT-MODEL.md) to distinguish new
  access or disclosure from trusted operator and catalog choices. The
  [security guide](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/security.md) specifies private reporting to
  `security@iceberg.apache.org`. Verify reproducibility and keep sensitive
  evidence private for human handling. No report was sent.

## Architecture and ownership

The [README](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/README.md) and [module rules](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/AGENTS.md#architecture)
describe a library embedded in engines. The following paths trace actual calls.

1. A client uses [Catalog](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/api/src/main/java/org/apache/iceberg/catalog/Catalog.java)
   to load a [Table](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/api/src/main/java/org/apache/iceberg/Table.java).
   [BaseMetastoreCatalog](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/BaseMetastoreCatalog.java#L45-L66)
   creates table operations and returns a `BaseTable` for an existing table.
   Catalog implementations control metadata access. [FileIO](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/api/src/main/java/org/apache/iceberg/io/FileIO.java)
   abstracts storage.
2. [BaseTable.newScan](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/BaseTable.java#L107-L111)
   creates a [DataTableScan](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/DataTableScan.java#L59-L97).
   Each refinement creates a scan. Planning dispatches to a root-manifest
   planner or filters data and delete manifests through `ManifestGroup` to
   produce closeable file tasks. Test both paths when shared logic changes.
3. [SnapshotProducer](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/SnapshotProducer.java#L494-L544)
   builds new metadata and calls [TableOperations.commit](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/TableOperations.java#L35-L64)
   against a base version. [TableMetadataParser](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/TableMetadataParser.java)
   handles persisted table metadata JSON. Keep snapshot and manifest references,
   schema IDs and format compatibility intact. Check defaults in
   [TableProperties](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/core/src/main/java/org/apache/iceberg/TableProperties.java)
   and any downstream REST update.
4. Generic reads and deletes live in `data/`, with format support in `parquet/`
   and `orc/`. Spark and Flink have version-specific adapters. Test shared
   behavior in the owning module under `src/test` and engine wiring in that
   version. [Settings](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/settings.gradle) map source directories to Gradle names.

The [coding rules](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/AGENTS.md#coding-conventions) favor narrow visibility,
behavioral names, specific exceptions, resource closure and lazy iteration.
The [compatibility policy](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/docs/contribute.md#semantic-versioning)
requires a major deprecation cycle for `iceberg-api` and a minor cycle for
common, core, data, ORC and Parquet. Preserve compatibility even where a
specific CI job is path-filtered.

## Toolchain and CI

- [Gradle 8.14.8 wrapper](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/gradle/wrapper/gradle-wrapper.properties),
  [build](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/build.gradle), [version catalog](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/gradle/libs.versions.toml) and
  [baseline](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/baseline.gradle) define Java 17 or 21, Scala integration,
  Immutables annotation processing, compiler checks, Checkstyle, Spotless
  with Google Java Format and scalafmt, JUnit 5 and Testcontainers.
  Edit annotated sources and regenerate outputs. Docker is needed for the
  full suite. The documented broad build is `./gradlew build`. Use the
  [focused commands](../SKILL.md#local-validation) for changed code.
- [Java CI](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/java-ci.yml) runs independent `core-tests`,
  `build-checks`, `build-javadoc` and `check-runtime-deps` jobs. PR matrices
  exclude JDK 21. The quick core check disables Spark, Flink and Kafka and
  skips Spotless and runtime dependency checks. Separate jobs build all
  modules without tests, run Javadoc and check runtime dependencies.
  [API compatibility](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/api-binary-compatibility.yml)
  uses `git describe` and tags to resolve `.palantir/revapi.yml` exceptions.
- [Version defaults](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/gradle.properties) select Spark 4.2. [Spark CI](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/spark-ci.yml)
  also covers 3.5 with Scala 2.12 and 2.13, plus 4.0 and 4.1. Spark 4.x
  uses Scala 2.13. [Flink CI](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/flink-ci.yml) checks 1.20,
  2.2 and 2.3 including runtime modules. Match the path filters and versioned
  `:check` tasks in these workflows or [Hive](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/hive-ci.yml),
  [Kafka Connect](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/kafka-connect-ci.yml) and
  [Delta Conversion](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/delta-conversion-ci.yml).
- [Docs CI](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/docs-ci.yml) builds changes under `docs/`,
  `site/` and `format/`. The [MkDocs guide](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/site/README.md) uses Python
  3.9+ and pip. Edit versioned content in `docs/docs/` and the site in
  `site/docs/`. [Open-API](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/open-api.yml) uses the
  [Makefile](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/open-api/Makefile), uv and Python 3.12 to validate YAML,
  generate `rest-catalog-open-api.py` from `rest-catalog-open-api.yaml`
  and check for a clean diff.
- [PR Title Check](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/pr-title-check.yml),
  [RAT](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/license-check.yml) and the
  [ASF allowlist](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/asf-allowlist-check.yml) run on PRs.
  Check for startup failures when jobs are absent. Inspect [CodeQL](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/codeql.yml),
  [zizmor](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/zizmor.yml), [Source Release CI](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/source-release-ci.yml)
  and [CVE Scan](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/cve-scan.yml) triggers. The latter
  blocks affected PRs on high or critical findings. The [labeler](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/labeler.yml)
  listens for a [Pull request signal](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/pull_request_signal.yml)
  workflow request. Rerunning a job does not reproduce that event.
  The [checks on #19523](https://github.com/apache/iceberg/pull/19523/checks) illustrate the Spark matrix.
- No repeatable flake, blanket rerun permission or universal hosted E2E
  command was established. Inspect the failed job, test logs and exact
  revision before a permitted targeted rerun. Reproduce with the affected
  module and its Docker fixtures. [Maven snapshots](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/publish-snapshot.yml)
  and [REST fixture image publishing](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/publish-iceberg-rest-fixture-docker.yml)
  use protected credentials outside ordinary PR checks. Local builds cannot
  establish publishing success.

## Pull request evidence

The 2026-12-14 search found no PRs by the contributor account in any state.
The peer sample used recent updates plus non-stale closures. Review timing
varied across the sample.

### Merged on 2026-12-14

| PR and labels | Scope and review evidence |
| --- | --- |
| [#19371](https://github.com/apache/iceberg/pull/19371) · API | Opened Dec 8. A null predicate example motivated changes to `BoundLiteralPredicate` and `TestPredicateBinding`. A [Dec 10 review](https://github.com/apache/iceberg/pull/19371#pullrequestreview-6272270251) reproduced failure without the fix and compared evaluator results. |
| [#19279](https://github.com/apache/iceberg/pull/19279) · core | Opened Dec 2. The description ties numeric parsing to the spec and calls out overflow. [Review](https://github.com/apache/iceberg/pull/19279#discussion_r4853595500) refined valid and invalid cases in `TestSingleValueParser` alongside `SingleValueParser`. |
| [#19475](https://github.com/apache/iceberg/pull/19475) · flink, docs | Opened Dec 11. Shared sink validation in Flink 2.3, sink tests and `flink-writes.md`. The test plan distinguishes rejected and permitted configurations. [Review](https://github.com/apache/iceberg/pull/19475#discussion_r4911470415) asked for explicit success assertions. |
| [#16220](https://github.com/apache/iceberg/pull/16220) · spark, core | Spark 4.2 action and `TestRewriteTablePathsAction`. A [merge comment](https://github.com/apache/iceberg/pull/16220#issuecomment-7707109001) requested backports, covered in [#19523](https://github.com/apache/iceberg/pull/19523). |

### Closed without merge

| Closure evidence | Classification |
| --- | --- |
| [#19491, Dec 12](https://github.com/apache/iceberg/pull/19491#issuecomment-7649201075) | Author withdrew a duplicate of [#19490](https://github.com/apache/iceberg/pull/19490), which narrowed the Spark version scope. |
| [#10784, Dec 11](https://github.com/apache/iceberg/pull/10784#issuecomment-7637298661) | Superseded by [#17399](https://github.com/apache/iceberg/pull/17399), which introduced `RepairTable` with a narrower scope. |
| [#17894, Dec 10](https://github.com/apache/iceberg/pull/17894#issuecomment-7587557401) | Author withdrew a Hive constructor after learning why catalog loading had moved to `CatalogUtil`. |
| [#18986, Dec 8](https://github.com/apache/iceberg/pull/18986#issuecomment-7519293308) | The analyzer behavior belonged to Spark. Review found no Iceberg integration behavior to exercise. |
| [#18804, Dec 14](https://github.com/apache/iceberg/pull/18804#issuecomment-7683448555) | Inactivity. The [stale workflow](https://github.com/apache/iceberg/blob/a1a5e6dd72dc4e32a1a78a41b9cdc49ae0683aaf/.github/workflows/stale.yml) marks eligible PRs after 30 days and closes after 7 more. This gives no verdict on correctness. |

### Overlap and inference

[Issue #19511](https://github.com/apache/iceberg/issues/19511) had no
comments and cited earlier work. Searching the number and “DataFrame time
travel” found [#19512](https://github.com/apache/iceberg/pull/19512), already editing `spark-configuration.md`
and `spark-queries.md`. Searches for `validateNoLegacyTimeTravel` and the two
filenames alone missed it. Inspect linked work and the actual file list.
No issue was selected or claimed. The [learning log](learning-log.md)
records the practical lessons about duplicate work and test ownership.

## Limits and refresh triggers

This local profile is provisional. The host's Java runtime lookup found no
JDK. No Iceberg Gradle, Docker, docs or REST build ran. Verify the focused
recipe on the first authorized contribution. Recheck the base, agent rules,
templates, governance, limits, workflow filters and version matrix whenever
they change. Confirm current ownership, applicable checks and branch rules
before treating any future change as ready. Publication and all associated
remote verification were outside the local bootstrap authorization.
