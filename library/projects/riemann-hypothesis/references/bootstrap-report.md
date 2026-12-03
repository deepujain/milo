# riemann-hypothesis bootstrap report

Snapshot: 2026-11-21 UTC, `main` at `371a1a26d5e17f604428e3a8ce6ce341cf517434`
(committed 2026-11-21T02:23:57Z)
Canonical repository: https://github.com/leanprover-community/riemann-hypothesis

## Observed contribution contract

- Identity: public, not a fork, not archived, language Lean, 201 stars, created
  2026-11-20T14:47:49Z, default branch `main`. The HEAD commit message says the
  repository "moved from" a personal account, so older links may point to the
  previous location. Description: "Byte-exact mirror and independent Comparator
  setup for the Lean formalization claiming a proof of the Riemann Hypothesis".
- License: none. README: the submission "belongs to its author and was published
  without a license. It is mirrored here unmodified, for verification only."
- Community files: no `CONTRIBUTING`, code of conduct, security policy, issue or
  PR template, or governance file (`community/profile` health 25%, README only).
  Issues are enabled; discussions are not.
- Only workflow: `.github/workflows/checks.yml` (`checks`), triggered on `push`,
  `pull_request` and `workflow_dispatch`, with two jobs:
  - `Source is identical to the published tarball`: downloads 14 archive parts
    from `alpo.ge`, checks the joined sha256, and requires `diff -r` of `src/`
    to equal `Only in src: Challenge.lean`, `lean-toolchain` and
    `lake-manifest.json` to be byte-identical, and `lakefile.toml` to be the
    original followed only by the marked block.
  - `Challenge compiles against Mathlib alone`: installs elan, fetches Mathlib's
    cache, builds `Challenge`, builds `lean4export` (tag `v4.33.0`) with the
    project's Lean, exports the challenge, requires the pinned sha256
    `bd484ac9886a96f26b1d9a7a59ebd45b7a70d102c015d4f31f9302bbdd6ab2b9` and
    uploads the `challenge-export` artifact.
- Access: the contributor account is authenticated with `gh` (HTTPS, scopes
  include `repo` and `workflow`); repository `permissions` are `pull: true`,
  `push: false`; `allow_forking: true`. The collaborators list returns 403
  without push access. Branch protection returns 404 (not readable or absent).
  Git push transport was not probed because nothing is published.
- Maintainer actions seen: a collaborator comment on issue #3 and on issue #2;
  19 of the 20 commits on `main` come from one committer (the other is the merged outside PR's commit); the workflow
  runs on first-time-contributor PRs are `action_required` (#8, #9, #10) until
  approved.
- Commit and sign-off rules: no DCO, CLA or signing rule found in any file read
  (unknown, recheck). The HEAD commit carries an AI co-author trailer, so the
  maintainers use AI assistance; no AI policy was found.

## GitHub access path

- `gh auth status`: logged in on `github.com` as the contributor account (a
  token from the environment and a keyring login), scopes `gist`, `read:org`,
  `read:project`, `repo`, `workflow`.
- Reads that worked through `gh`: repository metadata, trees, contents (raw),
  commits, open and closed PR lists, PR bodies, files and check rollups, open
  issues with comments, workflow runs and jobs, community profile.
- Denied: collaborators list (403, needs push access); branch protection (404).
- No connected GitHub integration was used, by the run's rule. No writes were
  attempted.
- Local clone: `git clone --depth 1` under the scratch folder failed with
  `Operation not permitted` on `.git/hooks/`, and a retry without hooks was
  rejected by the host. Repository files were read through
  `gh api .../contents/<path>` with the raw media type instead. Nothing from the
  submission was compiled or run.

## Architecture and ownership map

- Entry points: `src/Main.lean` (proves the five theorems; `riemannHypothesis`
  is `Formalism.VW.rh_of_every allChi` per `verification/NOTES.md`),
  `src/Statements.lean`, and `src/Challenge.lean` (statements importing only
  Mathlib). Source: `lakefile.toml`.
- Modules and boundaries: 175,187 `.lean` files, about 1.03 GB, 17.4 million
  lines, no comments, all in the import closure of `Main`
  (`verification/NOTES.md`). Directories under `src/`: `BuildAid`,
  `CompanionTheory`, `Development` (141,928 files), `Formalism` (18,254),
  `GroundTheory` (8,507), `Lemmata`, `PositivityTheory`, `ReciprocityTheory`,
  `Supplements`. The lakefile groups them into libraries by glob; `Main` has
  roots `Statements` and `Main`; `Challenge` has root `Challenge`.
- Interfaces, state, configuration, extension points: `comparator.json`
  (`challenge_module`, `solution_module`, `theorem_names`, `permitted_axioms`
  of `propext`, `Quot.sound`, `Classical.choice`, and external kernels Lean
  paranoid and nanoda); `export-targets.txt` (export arguments);
  `lake-manifest.json` (dependency pins). Mathlib is pinned to
  `0df444a360ea`, tag `v4.33.1`.
- Observed design: the repository is a verification harness around an
  untrusted submission, with the challenge exported from a clean clone before
  any submission code is compiled. Inferred intent: keep the source immutable so
  anyone can reproduce the verdict. The submission uses metaprogramming
  (`kexactB`, `kcopy`, `run_tac`, a command that copies declarations with
  `addDecl`), so only kernel replay, not elaboration, vouches for those proofs
  (`verification/NOTES.md`).
- Generated artifacts: `challenge.export` (CI artifact, not committed);
  solution exports are tens of gigabytes and are not committed.

## Design, coding, and testing conventions

- Stated guidance: README "Checking it" gives the verification steps: export the
  challenge from a clean clone, build the solution in a sandbox with no network,
  export it inside the sandbox, then run `lake comparator` with Lean `v4.36.0`
  from an empty directory. `verification/NOTES.md` documents sandboxes, tools,
  checkers and limits.
- Current accepted pattern: commits are small, edit one file or a few, and carry
  an imperative subject (for example "Set LEAN_ABORT_ON_PANIC=1 for builds and
  exports, as Comparator does"). The merged outside PR (#1) was a two-file,
  two-line change.
- Comparator config uses only checkers that can read this project; con-leche,
  con-ron and lean4lean are deliberately excluded with documented reasons
  (`verification/NOTES.md`, "Checkers").

## Technology and toolchain map

- Language and runtime: Lean `v4.33.1` (`lean-toolchain`); judging with Lean
  `v4.36.0`; `lean4export` tag `v4.33.0`; Lake; elan; bubblewrap for the
  Comparator sandbox. Source: README and `verification/NOTES.md`.
- Commands (source-derived, not run on this host): `lake exe cache get`,
  `lake build Challenge`, `lake build Main`, `lake env lean4export ...`,
  `lake comparator --config ... --challenge-from-export ... --solution-from-export ...`.
  Environment: `LEAN_ABORT_ON_PANIC=1`,
  `MATHLIB_CACHE_GET_URL=https://cache.mathlib.org/mathlib4`.
- Cost: hours, about 100 GB of disk, very large memory (the notes cite 163 GB
  peak for the export and 503 GB machines); hosted CI runs only the two fast
  checks.
- No Python, formatter, linter, type checker or docs generator exists on `main`.
  Open PR #7 would add Python scripts and tests under `scripts/` and
  `scripts/cache-bootstrap/` for a public Lake cache.

## Merged PR patterns

- One PR merged in the repository's first day: #1 "Get the Mathlib cache from
  cache.mathlib.org" by an outside contributor, 2 files, +2 / -0, opened
  2026-11-20T19:16:22Z and merged 2026-11-20T19:19:35Z by a maintainer with a
  merge commit. A one-sample pattern: tiny, infrastructure-only, merged fast.

## Closed-unmerged PR patterns

- None: zero PRs were closed without merging at the snapshot. Unknown pattern.

## Open work and overlap (snapshot)

| Item | State | Note |
| --- | --- | --- |
| PR #7 "Add public Cloudflare Lake cache and verified archive bootstrap" | open, non-draft, mergeable, both checks green, no reviews | 25 files; adds `scripts/`, `verification/CACHE.md`; edits `lakefile.toml` and `checks.yml`; body says the mirror check still compares the original after removing the cache prefix |
| PR #4 "chore: minimize imports" | open draft | author says it should probably not be merged; mirror check fails by design |
| PRs #8, #9, #10 (import and proof cleanups) | open drafts, workflow `action_required` | change `src/`, which the mirror guard rejects |
| Issue #2 import cone audit | open | collaborator thanked the author; no task |
| Issue #3 reduced build and proof map | open | AI-assisted community analysis; author corrected its numbers |
| Issue #5 reader's map of the proof | open | AI-assisted analysis with edits; no task |
| Issue #6 `.olean` hashes depend on build directory | open, no comments | a reproducibility report, not a patch request |

No issue carried a label, assignee, maintainer claim or linked PR. Issue-body
and comment PR links were read for #2, #3, #5 and #6 and none names a PR.

## Rules for the project skill

- Keep the mirror immutable: change nothing under `src/` except `Challenge.lean`,
  nothing in `lean-toolchain` or `lake-manifest.json`, and nothing before the
  marked block in `lakefile.toml`.
- Never claim or imply the proof is right or wrong; the repository's own
  position is that verification results are still being produced.
- Do not compile or run the submission on the host. Use an isolated, network-less
  environment for any build of `Main`.
- Treat a changed `Challenge.lean`, `export-targets.txt`, Lean version or Mathlib
  pin as an agreed change to the pinned export checksum, not a casual edit.
- Do not repair or adopt the source-cleanup PRs (#4, #8, #9, #10) unless a
  maintainer asks.
- Do not publish any comment, issue or PR on the user's behalf without
  authorization and the user's own words.

## Unknowns and refresh triggers

- Whether branch protection and required checks exist (404), who may approve a
  first-time-contributor workflow run, and whether a CLA, DCO, signing rule,
  license or contribution guide will be added. Recheck before any publication.
- Whether the maintainers want outside PRs at all beyond infrastructure; the
  sample is one merged PR.
- Whether the Mathlib cache and `alpo.ge` archive hosts stay reachable, which
  decides whether the two CI jobs are stable.
- Whether PR #7 merges, which would add Python scripts, tests and a cache layout
  and change the validation commands and readiness lanes.
- Refresh after any change to `checks.yml`, `comparator.json`, the pinned
  checksum, the repository location, or the arrival of the verification results
  in `verification/`.

## Registry decision

The new registry row uses `untracked` and **Dashboard visible**, so the project
shows on the dashboard with contributions paused. The bootstrap request did not
authorize contributions, so the Starfighter default target of five is not
activated and no schedule is created.
