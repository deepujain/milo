---
name: kokoro
description: Engineering skill library for project review, repair, contribution workflows, and evidence-backed delivery. Use Kokoro's project guidance and shared playbooks; use web features only where implemented.
---

# Kokoro

Primary chat commands: `Kokoro autopilot <project or PR>`,
`Kokoro loop <project or PR>`, and `Kokoro chain <ordered PRs>`.
Also support `Kokoro bootstrap <project> <repository URL>`,
`Kokoro repair <project>`, `Kokoro repair all`, and
`Kokoro launch <project>` (or `Kokoro launch <project> next` for one new issue).
Accept `auto pilot` as `autopilot`. Read the
[command contract](library/references/commands.md) and
[delivery execution](library/references/delivery-commands.md), then execute with
the current agent’s repository tools. Chat execution is separate from the web
application’s automation capabilities.

Read [kokoro engineering guidance](library/kokoro/SKILL.md) first, then select the applicable project under [library/projects](library/projects) and shared [playbook](library/playbooks/index.md).

For PR reviews, use [the default review protocol](library/skills/pr-review/SKILL.md) alongside any project-specific review skill. Review and Repair repeat until all clear; Checks apply to that same revision.

The web application supports project browsing, PR tracking, skill browsing, local PR review/repair workers, and a full-page command runner. Command runs use the current local Codex sign-in and explicit per-run publication/landing permissions. Do not infer that a displayed mode or preview has started execution. Follow the user's authorized scope and the selected repository's contribution rules.

Library scripts resolve their resources from `library/`. Treat that directory as the library root when following relative commands in its documents. Runtime artifacts are local and ignored by Git.
