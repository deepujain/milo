# Slurm patch submission details

Read this when recovering work from the wrong branch, regenerating a patch after
an amend, or filling the SchedMD attachment form.

## Changes made on the wrong branch

Stash them, sync, create the correct branch, then reapply:

```bash
cd /Users/dejain/nvidia/oss/slurm
git stash push -m "WIP: fix description" -- <list of changed files or omit for all>
git fetch upstream && git checkout master && git pull upstream master
git checkout -b fix-short-description
git stash pop
```

## Amend then format-patch

- If the host added tool attribution or the wrong author/Signed-off-by, give the
  user an **amend command block** first:
  `git commit --amend --no-verify --author="Deepak Jain <deepujain@gmail.com>" -m '...'`
  with the full message and `Signed-off-by: Deepak Jain <deepujain@gmail.com>`.
- Only after the commit message is clean should they run
  `git format-patch -1 -o . master..HEAD`. The patch contains the commit
  message, so formatting before amending preserves the bad line.
- If Signed-off-by shows "dejain", amend with
  `--author="Deepak Jain <deepujain@gmail.com>"` and a message that has
  `Signed-off-by: Deepak Jain <deepujain@gmail.com>`.

## Patch base

`git format-patch -1 -o . master..HEAD` produces a patch for the commit(s) on
the current branch that are not in master. Use this form so the right commit is
in the patch. Using only `-1 master` can output the wrong commit.

## Attachment form

When adding the patch on the SchedMD ticket:

- **File:** choose the `.patch` file.
- **Description:** one-line summary, e.g. "Patch: replace --export-dynamic with
  -export-dynamic in Makefile.am (Bug 11132, refreshed for current master)".
- **Content type:** check the **patch** box.
- **Obsoletes:** if your patch replaces an older attachment on the same ticket,
  check that attachment so it is marked obsolete.
- **Comment** (optional): short note for reviewers, e.g. "Same fix as in
  attachment 18529; refreshed for current master; applies cleanly."

## Push is optional

Pushing the branch to your fork (origin) is for backup; SchedMD reviewers use
the attached .patch file, not GitHub.
