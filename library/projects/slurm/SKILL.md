---
name: slurm-patch-contribution
description: >-
  Implements fixes or features for Slurm, prepares patches with git
  format-patch, and submits them via the SchedMD issue tracker (no GitHub
  PRs). Use when the user wants to contribute to Slurm, do a Slurm patch,
  follow the Slurm contribution recipe, says "next Slurm fix" or "Slurm
  contribution", or uses the one-word trigger "sweep" when the active
  repo/thread context identifies Slurm. Covers patch-based workflow and coding
  guidelines (Linux kernel style, Changelog trailer, sign-off).
---

# Slurm Patch Contribution Recipe

Command scope follows the [shared command contract](../../references/commands.md):
Setup configures; Repair maintains existing PRs; Launch repairs and fills slots;
Learn improves guidance; Status is read-only; Train runs Repair → Learn → Launch.
Apply the instructions below only to the requested phases. Legacy plain `sweep`
means Repair, never new-PR creation.

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md).
Project-specific instructions below override the shared protocol when they
conflict.
Every Slurm `train` includes Repair, Learn, and Launch and must use the
shared [sweep output contract](../../references/sweep-output-contract.md). Put
the SchedMD ticket and patch identity in the `PR` column because Slurm does not
use GitHub pull requests.

Slurm is **not** an Apache project. **There are no GitHub pull requests.** Contributions are submitted as **patches attached to tickets** on the SchedMD issue tracker. No "open PR" step: create or use a ticket, set severity **C - Contributions**, attach your patch file(s).

**Git commands:** Provide **full git command blocks** for the user to run in their terminal (sync, branch, commit, amend, format-patch, push). The user runs these commands; do not run git for them. When giving commit/amend/patch steps, include an amend block so they can remove host-added tool attribution and fix author/Signed-off-by before generating the patch.

## Shared execution guardrails

Apply the shared [execution guardrails](../../references/execution-guardrails.md). Project deltas:

- Do not silently assume target branch or release-branch expectations; resolve conflicts between ticket comments, linked history, and release branches before editing code.
- For Slurm, the verify loop ends with a clean patch artifact: build/test -> commit -> format-patch -> attach with a short tracker comment.

Reconcile departed tickets and patches per [contribution queues](../../references/contribution-queues.md) and [continuous learning](../../references/continuous-learning.md); check final SchedMD comments, resolution, attachment history, replacement patch, and any upstream commit.

## 1. Pick or define the work

- **Issue tracker:** [https://support.schedmd.com/](https://support.schedmd.com/)  - all Slurm issues and contributions go here.
- You can **pick an existing ticket** (e.g. a reported bug) and attach a patch that fixes it, or **create a new ticket** for your contribution and attach the patch.
- Prefer **well-scoped** work (single fix or small feature). Note the ticket number if one exists so you can reference it in the commit message and ticket description.

## 2. Sync with upstream, create branch (before any code changes)

**Do this before making any fixes.** Source is the GitHub mirror; upstream is SchedMD.

```bash
cd /Users/dejain/nvidia/oss/slurm
git remote add upstream https://github.com/SchedMD/slurm.git
git fetch upstream
git checkout master
git pull upstream master
git checkout -b fix-short-description
```

Use a descriptive branch name (e.g. `fix-sinfo-memory-parse`, `fix-<ticket>-short-description`). For bugfixes targeting stable: `git checkout slurm-24.11` (or the current stable branch) then create your branch from that.

**Remotes (one-time):** **origin** = your fork (e.g. `git@github.com:deepujain/slurm.git`), **upstream** = `https://github.com/SchedMD/slurm.git`.

| Type of change | Target branch |
|----------------|----------------|
| New features, CLI changes, RPC/state format changes | **master** only |
| Bug fixes | Current stable (e.g. `slurm-24.11`); may be deferred to next release by reviewers |

If changes already exist on the wrong branch, read [references/submission.md](references/submission.md) for the stash recovery block.

## 3. Implement (only after the new branch exists)

- Make only the changes needed; keep scope clear.
- **Coding style:** Slurm follows [Linux kernel coding style](https://www.kernel.org/doc/html/latest/process/coding-style.html) with Slurm exceptions:
  - **Tabs** not spaces; tabs 8 spaces wide.
  - **Lines** &lt; 80 characters (split long log/error messages on format sequences, commas, or periods).
  - **K&R braces.** Comments: `/* */` or `//`; follow kernel Ch. 8 for multi-line.
- **Formatting:** Use the repo’s `.clang-format` and `.pre-commit-config.yaml`; avoid reformatting lines you didn’t change.
- **Build:** Edit **Makefile.am** only, not **Makefile.in**. Changes to **configure.ac** or **auxdir/** get extra review.
- **Unit tests (do not wait to be asked):** For **new or changed public API** in `src/common/` (e.g. xstring, parsers), add or extend the matching `*-test.c` in `testsuite/slurm_unit/common/` (Check framework). For plugin-only or one-off bug fixes, tests are optional but welcome if straightforward. Keep each patch buildable and bisect-friendly.

## 4. Build and test before commit (mandatory, Docker)

**Do not commit or generate a patch until the code compiles and tests pass.** Slurm is **Linux-only**; on macOS or when build deps are missing, the **agent** runs one Docker build-and-test, then gives the user **only git commands** and SchedMD steps. Do not ask the user to run Docker unless they ask to verify locally.

```bash
cd /Users/dejain/nvidia/oss/slurm
./build-and-test-docker.sh
```

The script installs **check** so `make check` runs unit tests. Use only this script or the inline command in [references/build-and-test.md](references/build-and-test.md); read that file when the script is missing or for deps, test patterns, and what each Docker step does. Do not invent new Docker invocations.

Fix any **compiler errors** or **configure failures** before proceeding. Fix any **test failures** caused by your changes (or note in the ticket if unrelated).

**Patch-ready checklist:** `make` completes with no errors; `make check` exits 0; only intended files changed, no stray reformats; commit message has Changelog trailer and Signed-off-by, no tool attribution.

## 5. Commit

- **Changelog trailer:** Every commit must have a `Changelog:` trailer describing the change (for release notes).
- **Sign-off:** Slurm requires [Developer Certificate of Origin](https://developercertificate.org/) sign-off. Use `git commit -s` (or `--signoff`).
- **Author:** Deepak Jain &lt;deepujain@gmail.com&gt;. Use `--author` so the author line is correct.
- **Message format:** Short subject; optional body; then trailers, e.g.:
  ```
  Short subject line (e.g. Fix sinfo memory parsing)

  Optional description.

  Changelog: Fix incorrect memory display in sinfo for configured nodes.
  Signed-off-by: Deepak Jain <deepujain@gmail.com>
  ```
- **Commit command (with sign-off and author):** Give the user the full command block to run in their terminal (they run git; do not run git for them). Use `--author` and `-s`; do not add coding-agent attribution.
- **Amend / no tool attribution:** If the host added tool attribution or the wrong author/Signed-off-by, give the user an **amend block** first, then regenerate the patch. Read [references/submission.md](references/submission.md) for the exact amend and format-patch rules.
- Commit only the files you changed; no unrelated reformats. Put reformatting-only or style-only changes in a **separate patch** from functional changes.

## 6. Generate patch(es)

**Give the user the git commands to run.** Use **git format-patch** so author and commit message stay attached. Create patches **against the branch you branched from**.

```bash
# Single commit (user runs this)
cd /path/to/slurm
rm -f ./*.patch
git format-patch -1 -o . master..HEAD
```

This produces `0001-Short-subject.patch`, etc. **Attach these files** to the SchedMD ticket.

## 7. Submit via SchedMD (no GitHub PR)

1. Go to [https://support.schedmd.com/](https://support.schedmd.com/).
2. **Create a new ticket** (or open the existing one you’re fixing).
3. Set **Severity** to **C - Contributions** (for new tickets).
4. **Attach** the `.patch` file(s) from step 6. Check the **patch** content-type box, fill **Description**, and use **Obsoletes** for a replaced attachment. Read [references/submission.md](references/submission.md) for attachment form examples.
5. In the ticket description: short summary of the change, which branch the patch is based on (e.g. `master` or `slurm-24.11`), and reference any related ticket.
6. Before handing off a ticket description, patch summary, or follow-up tracker comment, run the final prose through the Pulsar `humanizer` skill at `library/skills/humanizer/SKILL.md`. Keep ticket numbers, commands, evidence, and exact claims unchanged.

Spelling/docs-only suggestions can be described in the ticket without attaching a patch.

**After submitting:** All patches are reviewed by SchedMD. Reply in the ticket if they ask for changes; generate an updated patch and attach it (or describe the change if trivial).

## Avoid common mistakes

| Mistake | Right approach |
|--------|-----------------|
| Opening a GitHub PR | Submit via SchedMD tracker; attach patch; severity C - Contributions. |
| Editing Makefile.in | Edit **Makefile.am** only. |
| Missing Changelog | Add `Changelog: ...` trailer to every commit. |
| No sign-off | Use `git commit -s` (DCO required). |
| One big patch with reformat + fix | Split: one patch for functional change, one for formatting if needed. |
| Format-patch before amending | Amend first; the patch carries the commit message. |
| Wrong format-patch base | Use `master..HEAD` so the patch is for your branch’s commit(s). |
| Committing without building or testing | Run the Docker build-and-test (§4) with **check** first. |

## Agent checklist

When the user says "pick up an issue", "Next Slurm fix", or "Follow the Slurm contribution recipe", run without being asked: pick the ticket → sync and branch (§2) → implement (§3) → add/extend unit tests if common API changed → Docker build and test with `check` (§4) → fix errors → give commit + amend + format-patch + SchedMD steps (§5 to §7).
