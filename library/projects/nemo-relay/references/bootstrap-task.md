# NeMo Relay local bootstrap verification

Outcome: configured NVIDIA/NeMo-Relay locally; dashboard visible, contributions paused.
Source snapshot: `7018fefc1b3d4ea4274cb9fbcf913b4e78241123` on `main`.
Local Git base: `de53a30928a6bde97a5b1f862e47e6721c42c55f`; unchanged, no commit created.
Reviewed source-profile identity: `16d837981ecb880d0d442ccba19294e0d743c4fb8ce28b5b34e40d4271bc18fe`.
This hashes the adapter, bootstrap report, learning log, queue policy and registry;
receipts are excluded to avoid a circular identity.

## Playbook completion

1. Confirmed canonical GitHub repository, public access, main, Apache-2.0, 0.11.0.
2. Verified authenticated gh reads. Skipped connector, mutation/transport probes,
   credential setup and login under explicit user constraints.
3. Read policy, templates, security, ownership, manifests/workflows and open state.
4. Mapped core, bindings, CLI, plugins, workers, configuration and queued events.
5. Derived toolchain/commands from source; recorded stricter Go manifest versus guide.
6. Compared lifecycle/code/test conventions with current source and accepted changes.
7. Listed 12 recent merged PRs; inspected #1548/#1547/#1546/#1539 in detail.
8. Listed eight closed-unmerged PRs; inspected #1515/#1426/#1532/#1533/#1534.
   Recorded explicit cap/wrong-branch reasons and marked guide closures unknown.
9. Persisted narrow source-linked lessons, without assuming maintainer intent.
10. Ran scaffold with workspace policy installation disabled, replaced all provisional
    defaults, and added one canonical adapter/registry row. No target issue selected.
11. Verified the actual Starfighter boundary, structural checks, links and full local profile.

## Verified checks

- `PYTHONDONTWRITEBYTECODE=1 bash library/scripts/verify-skill-layout.sh`: passed,
  including canonical graph validation and existing graph runtime unit tests.
- Actual `discoverProjects` from `lib/projects.js`: exactly one NeMo Relay entry,
  correct canonical adapter, `contributionPaused: true`, `contributionLimit: null`,
  six parsed issue-selection criteria. This proves discovery behavior, not that an
  already-open browser page has reloaded.
- `node --test test/projects.test.js test/commands.test.js`: 27 passed, zero failed.
- Seven relative Markdown links and 24 pinned source links resolve.
- Adapter frontmatter, newline/whitespace/conflict-marker checks passed.
- `git diff --check -- library/`: passed; new untracked Markdown checked separately.
- All other registry rows are byte-for-byte preserved. HEAD and pre-existing
  untracked `files/` hashes match the baseline. Git status contains only the new
  project directory, registry edit and pre-existing `files/`.
- Primary-agent review found no blocking defect. No independent review is claimed.
- The quality-vector receipt is validated with `verify_quality_vector.py`.

## Limits and exact blockers

The host lacks `just`, Cargo and Go. No upstream build, language tests, docs build,
installer, real model call or plugin E2E was run, and no dependencies were installed.
Source-prescribed commands remain provisional until a real contribution verifies them.

Publication, remote CI and externally submitted review are **blocked by the user's
local-only authorization**. Future contribution work needs explicit resumption and
write authorization, issue discussion/design approval, cap accounting, and any actual
runner/branch-protection gates. Development-team membership, write transport, exact
required checks and signing beyond DCO are unverified. Those limits do not block
the requested local bootstrap. No push, PR, comment, review, CI dispatch, merge,
auto-merge, schedule, branch, worktree, commit, credential or global setting change
was attempted; no other checkout changed.

Live evidence and source archive were obtained with gh and retained in a unique
TMPDIR directory. The local plan, baseline, discovery proof, review and graph state
are under `.starfighter/`. The graph records when evidence was registered, not the
original source-read timestamps.
