# OpenShell contribution queue policy

Target healthy open contributions: 0 (none authorized). Starfighter default
would be 5 (references/contribution-queues.md), but the bootstrap request did
not authorize contributions, so the project is paused.
Repository or contributor maximum: unknown. No numeric per-author cap was found
in `CONTRIBUTING.md`, `AGENTS.md`, `GOVERNANCE.md`, or the PR workflows, and
`.github/pr-limits.json` is absent (checked 2026-12-10 UTC at
`f9d5058e0cd312b6b64144b63c6caa25cbcc06f4`).
Configured by: bootstrap request plus Starfighter default. Registry row is
`untracked` with "Dashboard visible", so the project shows on the dashboard
with contributions paused.
Refresh trigger: before every Launch/Train run and immediately before
publication; whenever `CONTRIBUTING.md`, `AGENTS.md`, `CI.md`,
`.github/frozen-paths.toml`, `pr-issue-acceptance.yml`, or the `main` rulesets
change; or when a maintainer states a per-author cap or changes outside-PR
eligibility.

Effective cap: 0 until the user resumes contributions for this project. Even
when contributions are active, outside PRs from accounts without repository
write access require an open issue in `ai-openshell/openshell` labeled
`state:accepted` (every linked issue must be accepted), DCO sign-off,
maintainer workflow approval for CI runs, and human maintainer approval from
`MAINTAINERS.md`. Expect fork PR workflows to remain pending until a
maintainer approves them; record that as an external blocker per PR rather than
repushing or churning branches.

Bootstrap starts no contributions and creates no schedule. It permits local
preparation only: issues, comments, claims, pushes, PRs, reviews, and chat
messages are external writes and need their own authorization. Before each
contribution recount the contributor account's authored open PRs, including
drafts, and follow the shared
[queue policy](../../../references/contribution-queues.md). No merge or
auto-merge authority is implied.
