# NeMo Fabric learning log

2026-10-02 bootstrap: PR #344 was closed because a main/0.4 fix superseded the
backport. Check release intent and existing main fixes before investing in a
backport. Source: https://github.com/NVIDIA/NeMo-Fabric/pull/344.

PRs #355 and #342 reinforce the explicit policy to pair dependency edits with
attribution and license evidence. No universal rule inferred from unexplained
closures #331 or #330. See [bootstrap report](bootstrap-report.md).

2026-10-27 bootstrap refresh: merged [#502](https://github.com/NVIDIA/NeMo-Fabric/pull/502)
updates adapter behavior, README, descriptor defaults, catalog and focused tests
together. Review distinguishes a descriptor-description mismatch from executable
defaults, and an approval explicitly separates focused proof from an unrerun B200
task. Keep metadata in parity and report the exact boundary validated.

Closed [#484](https://github.com/NVIDIA/NeMo-Fabric/pull/484#issuecomment-6427052494)
was explicitly addressed by #489; [#483](https://github.com/NVIDIA/NeMo-Fabric/pull/483)
directs review to #489's combined fixes. Follow replacement work before reviving
a closed branch. No rule is inferred from #496's unexplained closure or from
merged bodies that omit sections required by the current prepare-pr skill.
