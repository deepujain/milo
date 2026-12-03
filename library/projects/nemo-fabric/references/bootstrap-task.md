# Bootstrap task receipt

Outcome: refresh NVIDIA/NeMo-Fabric locally in this Starfighter checkout; no contribution work.
Snapshot: 2026-10-27, upstream main `07281a40ad9c147f35531551e5d33c162f49321c`.
Local Git base: `1b1bce77c3552ea91277ec11909fb61e03a464e1`. No commit was created.
Reviewed profile identity (SHA-256 of sorted path/content hashes): `ffb97b19f286362eb7cf5b72b2888e2cba7915c335f12e0c7c08320414beabe1`.
The identity covers the adapter, report, queue policy, learning log and registry.

## Completed Bootstrap Project playbook

1. Confirmed canonical repository, public active status, main branch and Apache-2.0.
2. Verified authenticated gh reads. Connector, transport/write probes and credential
   setup skipped under explicit user constraints. Effective API permission is pull
   access with push false; developer membership remains unverified.
3. Inspected policy, AGENTS, CODEOWNERS, PR/issue templates, security, workflow and
   manifest sources, plus open issue/PR lists. Candidate-specific screening skipped:
   bootstrap selects no issue and starts no contribution.
4. Mapped core, CLI, PyO3, SDK runtime, provider/task-server and adapter boundaries.
5. Mapped Rust/Python/TypeScript, uv/npm/just, generated surfaces and hosted lanes.
6. Compared guidance with current source and accepted change patterns.
7. Inspected merged PRs 515, 502 and 499, including bodies, files and reviews;
   inspected patches for 502/499. Their validation claims were not rerun here.
8. Inspected closed-unmerged PRs 496, 484 and 483. Explicit replacement evidence
   supports 484/483 -> 489; 496's closure reason is unknown.
9. Recorded narrow metadata-parity, proof-limit and replacement-following lessons.
10. Reused the existing canonical adapter and registry row; creation/scaffolding
    skipped to prevent duplicates. Preserved untracked state and corrected the
    conflicting provisional queue default. Refreshed local evidence and receipts.
11. Verified structure, actual discovery behavior, parsing, links and patch hygiene.

## Verified local outcomes

- `PYTHONDONTWRITEBYTECODE=1 bash library/scripts/verify-skill-layout.sh` passed,
  including its graph workflow validation and runtime unit suite.
- Actual `discoverProjects` returns no NeMo-Fabric card while the registry says
  untracked. This is the expected preserved behavior, not a discovery failure.
- Exactly one canonical adapter and one registry row; `issueCriteria` parses six
  rules. The adapter remains directly readable at its canonical library path.
- Nine relative Markdown links resolve. Twenty-eight current pinned source links
  match files downloaded through gh. Historical learning links remain historical.
- `git diff --check -- library/projects/nemo-fabric library/references/project-contribution-limits.md`
  passed. Pre-existing changed/untracked file hashes and other registry rows match
  the initial baseline. All new tracked edits are inside library/.
- Final gh read confirmed upstream main still matches the inspected source SHA.
- Final review by the primary agent found no blocking defect in this local profile.
  No independent reviewer was required or requested; none is claimed.

## Evidence and authority limits

All 47 pinned source files and six PR evidence sets are under workspace TMPDIR
`starfighter-nemo-fabric-bootstrap-20261027`; graph state, plan and check logs are there.
Graph evidence records when results were recorded, not the earlier source-read times.
The profile remains provisional: no full upstream checkout or development environment
was prepared, and upstream build, test, inference and sandbox commands were not run.
Source setup would retrieve other repositories; no such source was fetched or read.
Branch protection, developer membership, transport and signing beyond DCO remain
unverified. These are explicit limits, not passed contribution gates.

Publication-dependent steps are blocked by the user's local-only authorization.
Future contribution work also needs explicit resumption of the untracked project
and verified approved-developer access or maintainer adoption. No push, PR, comment,
review, dispatch, merge, auto-merge, schedule, Git branch/worktree/commit, global
configuration change or credential change was attempted. No other checkout changed.
The requested local bootstrap has no remaining blocker.
