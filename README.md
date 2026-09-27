# Pulsar

An engineering skill library and local web workspace for pull requests. Private development preview. **Autopilot · Loop · Chain.**

Pulsar combines an interactive product preview with real GitHub tracking and local Codex review workers. It uses the GitHub CLI and your existing Codex sign-in. An OpenAI API key is not required when Codex is authenticated through ChatGPT.

## Run

Requires Node.js 22+, `gh`, and `codex` on PATH.

```sh
git clone https://github.com/deepujain/pulsar.git
cd pulsar
npm start
```

Open **http://localhost:4317**. There are no runtime npm dependencies or build steps. Fonts are bundled locally; project logos load from official external sources.

The app opens to a project launcher with live GitHub data. Choose a project icon to open its PRs, then use **View pull requests** to browse its Open and Closed tabs. Projects are discovered from Pulsar’s owned `library/projects` adapters. The skill library is stored in this repository and has no dependency on another skill checkout. GitLab adapters are listed but do not have a live connector. Open-PR badges appear only after a successful sync. Project artwork loads directly from official GitHub repositories. Projects without separate artwork use their organization’s mark; an unavailable image falls back to a folder icon. Dark/light appearance is saved locally. Inter is bundled under its OFL license. Use the **Live GitHub** menu to explicitly enter the simulated preview. Add a PR URL, then open its details to inspect checks or start a review. Configure the matching local repository under **Settings** before running agents.

If needed, authenticate in a terminal:

```sh
gh auth login
codex login
```

## What is implemented

- Project launcher with official logos, nonzero open/merged counts, and persistent White/Dark appearance.
- Separate Open and Closed tabs, with All closed / Merged / Not merged filters. Closed history loads on demand (up to 1,000 PRs per repository).
- Links from project and PR details to your authored PRs on GitHub.
- Responsive web interface, three mode tabs, PR search, details, review reports, activity, connection settings, and keyboard-accessible dialogs.
- Clearly labeled simulated journeys for Autopilot, Loop, and Chain. The sample PRs never trigger GitHub writes.
- Real PR import, check and review status, commit identity, refresh errors, and once-per-minute GitHub polling.
- A shared local HTTP API and server-sent update events.
- Codex code review, deep review, and local fix actions. Each action verifies the repository origin, fetches the PR head, checks its identity, and creates a detached worktree under `.pulsar/worktrees`.
- Review workers use a read-only sandbox; fix workers use workspace-write. Workers are instructed to avoid posting, pushing, merging, installing packages, or running live external tests. Respect the CLI sandbox limits for your host.
- One worker at a time, a 20-minute execution deadline, stop control after execution starts, persisted reports, and interrupted-run recovery after service restart.
- GitHub-confirmed merge transitions trigger celebration once per browser profile. Importing an already merged PR does not celebrate. Reduced motion uses a static message.
- Local settings and event history saved atomically under ignored `.pulsar/`.

## Product boundary

This is the **first web implementation**, not a finished autonomous delivery service. These capabilities remain to be connected:

- Automatic review dispatch on pushes and automatic repair cycles.
- Publishing inline GitHub reviews/checks or pushing local fixes.
- Policy-enforced merge-queue entry and auto-land.
- Chain dependency editing, restacking, and ordered landing.
- Executable `pulsar` CLI and MCP/ChatGPT plugin. Commands displayed in the preview illustrate the proposed interface.
- Integration with Pulsar's durable graph runtime and complete repository approval gates.

Choosing a mode for an imported PR records its intended workflow; it does not enable automatic mutations. GitHub approval and check summaries are displayed as evidence, never treated as merge authority. Review reports become stale when their recorded head no longer matches the PR.

## Local operation

The service binds only to `127.0.0.1`, checks Host and Origin, serves an explicit file allowlist, and requires JSON for mutations. Credentials remain in the existing GitHub/Codex stores; the app returns only connection status. This is a single-user local tool, not a public server.

The Mac and service must stay running for polling or agents to continue. Closing the browser does not stop an agent. Restarted worker processes are marked interrupted; they are not silently resumed. Worktrees are retained for inspection, especially local patches. Use `git worktree remove <path>` after preserving wanted work; never force-remove unreviewed changes.

## Verification

```sh
npm run check
```

Browser tests require Playwright with Chromium:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright node test/browser.cjs
```

The browser tests cover mode switching, the preview journey and celebration, PR details, search, invalid URLs, settings, reduced-motion detection, and desktop/mobile overflow. Domain tests cover URL boundaries, merge-confirmation semantics, mixed checks, and persisted restart behavior. API integration tests use fixture executables to verify review/deep-review/fix completion, sandbox selection, changed-head rejection, and local HTTP boundaries without launching an AI agent or modifying GitHub. Live GitHub import has been exercised; real Codex worker execution must be validated with a deliberately selected PR before relying on its reports.

Project logo references follow the oss-contribs showcase where available. Merged totals are live GitHub search counts for the authenticated author, refreshed hourly; they can differ from manually tracked or externally landed contributions. Unknown counts remain unknown. Historical totals do not trigger confetti.

Repository acceptance rules follow [dj-open-source-tracker](https://github.com/deepujain/dj-open-source-tracker/tree/main/skills/oss-contribution-readme). Spark maintainer merge evidence, PyTorch’s Merged label, and Hermes salvage PRs with matching authored commits count toward merged contributions. The original GitHub state is preserved; details link the acceptance evidence. Historical credit does not trigger confetti.

## Skill library

Pulsar owns `library/`: 29 skill entry points plus project references, playbooks, workflows, scripts, and supporting files. Use **Skills** in the sidebar for the entire library, or **Project skills** inside a project for its guidance. Shared guidance is available in the same browser. Review workers receive the owned core and project skill text; supporting files remain available by path. Imported tools and automations are preserved, not automatically installed or activated.  `library/IMPORT.json` records source-file hashes at import; `library/LICENSE` preserves the original license.

Use the root [SKILL.md](SKILL.md) as the Pulsar agent skill entry point. The web application and bundled library are maintained together; autonomous features remain explicitly marked as unfinished.
