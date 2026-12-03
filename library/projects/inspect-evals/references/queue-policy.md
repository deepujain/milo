# Inspect Evals contribution queue policy

Target healthy open contributions: 5
Repository or contributor maximum: no public numeric cap found as of 2026-09-14
Configured by: Starfighter default target, bounded by current upstream policy
Refresh trigger: before every replenishment run and immediately before each publication

Count only open PRs authored by the configured contributor. Draft PRs count toward the target because upstream requires agent-opened PRs to remain draft until human review.

Before implementation, require an open issue, inspect its complete discussion and development links, search for overlapping PRs and affected paths, and obtain assignment as required by `CONTRIBUTING.md`. A candidate without assignment is not publication-ready.

New eval implementations do not fill this queue through a direct code PR. They use the register-submission issue workflow after the eval exists in an external repository.

Each fork PR head requires maintainer authorization before external tests run. Do not reduce the target because another PR is waiting for `ok to test`, review, or CI.

Do not publish beyond the lower of 5 and any live upstream per-author cap discovered during the final refresh.
