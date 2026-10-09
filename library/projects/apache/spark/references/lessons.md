# Spark lessons from real contributions

Read this when upstream `Build` statuses stay queued, missing, or red while the
PR head is unchanged.

## CI status mirroring

- **Treat global updater failures as infrastructure, not PR defects.** When
  `apache/spark` `update_build_status.yml` repeatedly fails while mapping a
  check-run conclusion such as `startup_failure` to GitHub's allowed check
  conclusions, and the PR head, fork workflow run, review comments, and inline
  comments are unchanged, do not rebase or push just to shake loose queued
  `Build` statuses. Report the affected PRs as queued/blocked by updater
  infrastructure and keep checking until the current-head status changes.
- **Use fork workflow runs as head evidence when upstream status mirroring is
  broken.** For forked Spark branches, compare the fork Actions run `head_sha`
  to the PR `headRefOid` before deciding whether a queued or missing upstream
  `Build` status is actionable. A green fork run on the exact PR head is useful
  evidence, but it does not replace maintainer-visible upstream CI when the
  mirror recovers.
