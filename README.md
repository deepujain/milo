# Milo

Milo is an autonomous software factory. Its AI agents triage open-source issues,
write and test code, and carry pull requests through CI to review.

**Shepherd** monitors open PRs across projects. When CI fails or a reviewer
requests changes, Shepherd starts **Repair**. If CI needs maintainer approval,
Shepherd waits and picks up the PR when checks resume.

The factory checks GitHub in batches each minute when the API budget allows.
A changed check, commit or review wakes the repair queue. An unchanged
maintainer handoff needs no agent. Before a new automatic build, the queue
rechecks issue ownership and linked PRs. A blocked issue gets another look
after 30 minutes while the next eligible issue can start. Projects that require
assignment can declare **Issue assignment** with the line `Issue assignment: required`
in their project skill.

Workers keep separate worktrees and reuse package caches under the project's
`.ws-cache` directory on its configured disk. After an interruption, Milo
checks the saved repository, branch and commit before resuming from a checkpoint.
Required tests and publication checks still apply.

For automatic recovery, choose **Settings → AI agent → Agent routing** to
approve backup providers. Choose **Projects → Runs on → Standby** to authorize
another machine to take over an offline project. Both options default to off.
See [Agent routing and recovery](docs/recovery.md) for limits and setup.

Track your PRs in the **web interface** or **Mac app**, or use **chat commands**
with your coding agent. All three share the same skill library.

| | Web interface | Chat commands |
| --- | --- | --- |
| Where | `http://localhost:4317` | Cursor, Codex, ChatGPT with coding tools, or another coding agent |
| Best for | Browsing projects, watching PRs, reading skills | Onboarding, reviewing, repairing and creating contributions |
| Account | Your GitHub CLI and Codex or Cursor sign-ins | Your agent's own account and model |

Milo has no model subscription of its own. Work runs on the agent and
account you already use, and counts against that allowance.

## Mission Control

Open [Mission Control](http://localhost:4317/?page=mission) for a factory-wide
conversation or select Triage, Build, Repair, Shepherd, Testing or RSI. The
activity panel opens PR details and run reports. You can close the page without
interrupting scheduled work.

- Select a PR under **Live activity** for elapsed time, tokens, last confirmed
  Milo push and run logs. **Open Agent Graph** opens that PR in Workspace
  with its stations, parallel checks and Agent Timeline.
- Ask “What happened overnight?”, “What needs me?” or “Recovery status” for a
  local report. These use the same PR and worker data as the dashboard.
- Try “Triage Grove”, “Prioritize Grove and Snapshot”, “Pause new contributions
  and focus on repairs” or “Run RSI”. Review the proposed action and confirm
  before Milo submits it. Existing project limits and permissions still apply.
- Other questions use one read-only Codex turn when Codex is selected and a
  worker is free. The model receives the question, recent messages and a
  summary of tracked projects, PRs and workers. Keep secrets out of chat.
  Local reports remain available in Monitor Only mode.

The browser keeps the last 24 messages per conversation in this tab. **New
chat** clears the selected conversation. Milo records agent usage in Activity.

## Mac app

Unzip Milo, move it to Applications and open it. The app starts the bundled
local engine automatically, or connects to Milo if it is already running.
Node.js and GitHub CLI are included. Use Git and sign in to GitHub and
your preferred coding agent to work on repositories.

The main window uses the same interface as the browser. Inside Workspace's **Agent Graph** tab, **Native view** opens a live
track, station details and an open-work chart based on the same PR state.

To build the Mac app from source instead, run the following from this checkout.

```sh
./macos/build-app.sh
open 'macos/dist/Milo.app'
```

See [Mac app architecture and verification](macos/README.md) for the code layout,
feature coverage and distribution requirements.

## Web interface

The top bar has **Projects**, **Workspace**, **Pull requests** and
**Activity**, plus Skills, Guide, theme, page style, music and Settings. A pill
shows running agents from any page.

### Projects

A card per project: open PRs against its slot limit, merged count, PRs that
need you, and tags such as **On fire**, **Stale** or **Repair only**.

![Projects page](docs/screenshots/projects.png)

- Sort by **Most merged**, **Needs you** or **A–Z**; **Share** saves the page as a PNG.
- **Discover** finds active AI repositories that merge outside contributions.
- **Add project** onboards a GitHub repository.
- Tick cards to run **Reload**, **Repair**, **Learn**, **Top up**, **Launch** or **Train** across them.

### Workspace

Pick a project, or **All projects**, and work in its tabs.

- **Issues:** issues assigned to you or linked to your PRs.

  ![Workspace Issues tab](docs/screenshots/workspace-issues.png)
- **Triage:** screens open issues read-only, ranks them, and says why each was ruled out.

  ![Workspace Triage tab](docs/screenshots/workspace-triage.png)
- **Research:** writes a brief for an issue, then **Launch** builds, tests and opens the PR.

  ![Workspace Research tab](docs/screenshots/workspace-research.png)
- **Agent Graph** shows every open PR at its real stage, with the next step in the action bar.

  ![Workspace Agent Graph tab](docs/screenshots/workspace-live.png)
- **Pull requests:** your PRs by whose move it is; tick them to Repair, Loop, Autopilot, Chain and more.

  ![Workspace Pull requests tab](docs/screenshots/workspace-prs.png)
- **Review:** reviews of other people's PRs (see [PR reviews](#pr-reviews)).
- **Receipts:** prints your merged PRs (see [Receipts](#receipts)).

#### Agent Graph stations

The station diagram shows where a PR stands: Issue, Repair, Commit, Push, then
CI, Images and CodeRabbit (a push starts them together), PR Advisor, E2E,
Approval and Land. Each station shows its state and count; click one for its
lanes.

![Station diagram](docs/screenshots/stations.png)

#### Agent Timeline

Each Goal round and the time spent per station, with totals across the top.
**Clock** draws each round as a row on one clock; **Rounds** makes each round a
column with the stations as rows.

![Agent Timeline, Clock view](docs/screenshots/timeline-clock.png)

![Agent Timeline, Rounds view](docs/screenshots/timeline-rounds.png)

### PR reviews

The Review tab lists PRs that request your review. Milo reviews them and
drafts the comment; you decide what gets posted.

![Workspace Review tab](docs/screenshots/workspace-review.png)

- **Mode:** **Autopilot** posts its decision, **Copilot** drafts it for you, **Off** only notifies.
- **Journey:** Requested, Checkout, PR gates, Code review, Reproduce & verify, Agent Decision, Human in Loop and Outcome.
- **Posting:** Comment, Request changes or Approve. Milo rereads the PR first and refuses if the head changed.

It never approves or merges your own PRs.

### Receipts

The MERGE-O-MATIC 40 prints your merged PRs for a week, month, quarter, year or
all time. Every line is real GitHub data. **Print**, **Share**, **Download** or
**Record** a video of it printing.

<img src="docs/screenshots/workspace-receipts.png" alt="Workspace Receipts tab with a printed receipt" width="600">

### Pull requests

Every PR you authored across projects: **Open**, **Merged** or **Closed · not
merged**, with search (press `/`). **Quiet 30+ days** finds stale PRs to close,
and **Track a PR** adds one by URL. The details drawer shows checks, the next
step and a readiness table under the same stations as Live.

Choose **Snooze** in PR details for one, six or 24 hours, or until GitHub
reports new activity such as a commit, review or check change. GitHub monitoring
continues. Stop active or queued work first. Use **Wake now** to end Snooze
early. Milo rechecks eligibility and keeps other pauses and ownership rules.

![Pull requests page](docs/screenshots/pull-requests.png)

### Activity

Activity shows live runs and the last seven days of finished runs. The project
list shows open PRs and active agents. Expand a run to read its report and log.
Milo cleans up old logs and reports automatically. It preserves work
needed for recovery, PR evidence and usage accounting.

![Activity page](docs/screenshots/activity.png)

### Skills, Guide and Settings

- **Skills:** browse Milo's guidance and each project's adapter and skills.
- **Guide:** previews of each workflow and copyable chat commands.
- **Settings:** Projects and storage, Agents and allowance, and Personal sections.

Home projects have first priority. Other queues use observed maintainer responses,
reviews and merges to rank Hot projects ahead of Cold ones. A slider controls
the activity window, from 1 to 30 days, with a 7-day default. Everything else is
Cold, and rankings can be overridden. Home PR repair focus pauses all
new contributions and other projects until turned off, independently of quota resets.

Settings automatically moves idle Cold projects to a configured external drive.
Busy projects wait, and reconnecting the drive resumes pending moves. Moves verify
file checksums and Git worktrees before freeing the original copy, preserve saved
paths, and recover from interruption. Drive identity is checked before work starts;
disconnected projects wait without cloning another copy internally. Existing backups
remain outside Milo's dedicated folder. Home projects stay internal.

In **Resources → Storage**, Project storage shows an Orbit usage bar and Breakdown
maps the folders. **Free up space** checks and removes safe unused files in one click.
It clears ignored rebuildable dependencies from inactive managed checkouts and PR
folders, including projects with open PRs. Clean projects without open PRs can release
their working files while keeping Git objects, branches, unpublished commits, hooks
and reflogs. Milo restores missing source files when the checkout is used again.
Active work, local source changes, unknown personal files and user checkouts stay.
Discarding local source changes still requires explicit confirmation. Merges trigger
cleanup promptly, failed or busy cleanup retries, and reports and pictures stay in history.

Project mode and open PR slots are sent to workers as current runtime settings,
including Research and resumed turns. They override stale local bootstrap pause
notes while preserving upstream rules and the permissions of the current action.

Settings also reserves low quota for selected priority projects. NemoClaw and
NemoClaw v1 are selected by default. At 20% remaining reported allowance, other
projects stop starting work or repair turns until the first day of next month.
The threshold and priority projects are editable. When remaining allowance is
unavailable, Settings says so and offers a manual priority-only switch; provider
quota-exhaustion errors also activate protection. Budget holds survive restarts
and expire automatically, while explicit project pauses remain in place.

| Skills | Guide | Settings |
| --- | --- | --- |
| ![Skills page](docs/screenshots/skills.png) | ![Guide page](docs/screenshots/guide.png) | ![Settings page](docs/screenshots/settings.png) |

### Style, sound and the cat

- **Page styles:** Normal, Halloween, Crayon or Game, each light or dark.
- **Music:** a short loop for the style, off by default.
- **Celebrations:** a confirmed merge or approval sprays candies, pumpkins or crayons.
- **Record** a narrated walkthrough of **This page** or the **Whole product**.
  Share the Milo tab in Chrome or Edge. The recorder prepares each line
  locally and includes both captions and speech in the video. No microphone
  or tab audio is needed. Press Escape to stop early.
  - The recorder prefers Kokoro's Heart voice. On macOS, Samantha narrates
    the whole tour if the neural voice is unavailable. If neither voice works,
    recording stops before the first frame.
  - For neural narration, put the official
    [Kokoro model and voices](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)
    in `.milo/narrator/` as `kokoro-v1.0.onnx` and `voices-v1.0.bin`.
    Install `kokoro-onnx` and `soundfile` in a Python virtual environment at
    `.milo/narrator/venv`. Set `MILO_VOICE_DIR` to use another folder.
- **Agent Graph replay** saves a separate 1440p, 60 fps video.
- **The cat:** in the Game style, a cat plays on the Agent Timeline while the PR runs.
  - It hops between bars, climbs the upright lines like ropes, and visits the stations and PR chips.
  - Bars and chips bounce and wobble under it, then settle back. It never falls out or loses a life.
  - Tap it for a trick, double-click it to hear the PR's status line.
  - Double-click anywhere else to drop a fish; it heads there and eats it.
  - With music on it meows with real recordings; with music off it is silent.
  - **Play game** beside the timeline turns the Rounds view into a course, one PR per stage.

## Get started

Requires Node.js 22+, Git, the GitHub CLI (`gh`) and a coding agent. Milo
supports Codex, Grok Build, Claude Code, Perplexity Computer and Devin.
Sign in to `gh` and your agent first. For a new installation, run

```sh
npx --yes github:deepujain/milo
```

This starts Milo from a reusable checkout in `~/.local/share/milo`.
If you already have a checkout, keep running `npm start` there.
See [installation and updates](docs/install.md) for details.

To clone the source yourself, run

```sh
git clone https://github.com/deepujain/milo.git milo
cd milo
npm start
```

Open [localhost:4317](http://localhost:4317). No build or package installation is
needed. Milo loads its themes, charts and recorded tours directly from
[public/orbit](public/orbit).

A fresh install opens **Set up Milo**: tools, agent, git identity, checkout
folder and projects. Your answers stay in local state. Set `MILO_SETUP=off`
to skip it.

To add a project, choose **Add project** on Projects and enter its GitHub URL.
New repositories start with contributions and repairs enabled. Milo checks
GitHub and starts triage when automation allows. The default cap is 10 open PRs
or the repository's lower per-author limit. Branches share the repository's
settings. Adding an existing project again preserves its settings.

### Phone access

[Pair a phone](docs/mobile.md) to see active agents and PRs, pause local
agents, or enable repairs only. Merge alerts work while the mobile page can
refresh. The optional gateway requires a dedicated private HTTPS address.
Keep the main dashboard on localhost.

### Run Milo inside Devin

Start `npm run devin` in a dedicated checkout on the Devin machine. This
selects Devin for a fresh instance, defaults to one worker and names the
machine `cloud-devin`. Use **Settings → Agents** for project overrides.
The [Devin setup guide](docs/devin.md) includes a session prompt, unattended
CLI setup and GitHub access checks. Work pauses when the VM sleeps.

## How runs work

- Every action opens a dialog that lists the PRs and permissions first; nothing starts from selection alone.
- Reload and Explain are read-only. Other actions prepare work locally and push only when you allow it for that run.
- Repairs run in isolated worktrees, so your local changes are safe.
- **Settings → Agents → Worker pool** controls concurrent work. Runs waiting on hosted CI release their workers.
- Each Repair or Build runs its own checks, including pre-push checks. Managed commands run at low priority with disk and time limits. Nested tools share the outer command’s time limit.
- **Project memory and RSI** use short, predefined lessons from maintainer requests. RSI looks for the same problem on at least two PRs within 24 hours. Its optional round judge is off by default. When enabled, it samples 10% of PRs during existing self-improvement runs, capped at five requests per rolling week. Pausing RSI still stops those runs.
- Automatic before-and-after tests, explanations and evidence updates use spare workers after repairs and builds. Required project checks stay with the agent doing the work.
- Milo keeps before-and-after results in one PR comment. To enable automatic PNG uploads, create a separate `pr-evidence` branch in a public repository you own and put `{"repository":"YOUR-LOGIN/YOUR-REPO"}` in `.milo/testing-images.json`. The images remain public in Git history. Milo checks that both source repositories are public and verifies the hosted PNG before posting. Without this setting, use **Copy image** in Testing.
- With an external drive configured, new Active and Quiet projects start there. Use **Settings → Projects** to choose a disk and confirm a move. The repository and its branch worktrees move together once idle. Core projects stay internal.
- Milo never bypasses branch protection, required reviews or repository policy. A missing human step is reported, not worked around.

## Chat commands

Load [the Milo skill](SKILL.md) into your coding agent. The agent needs the
Milo library, the target checkout and GitHub tools.

| Command | What it does |
| --- | --- |
| `Milo autopilot <project or PR>` | Review, repair, re-review and checks. Lands only with explicit merge authority. |
| `Milo loop <project or PR>` | Reviews and repairs until clear or blocked. Never merges. |
| `Milo chain <parent PR> <child PR>` | Works dependent PRs in order. |
| `Milo bootstrap <project> <repo URL>` | Writes the project adapter. |
| `Milo repair <project or all>` | Fixes review, CI and conflict issues on your open PRs. |
| `Milo launch <project> [next]` | Repairs first, then picks issues and opens PRs within the project's cap. |
| `Milo learn <project>` | Studies PR outcomes and improves project guidance. |
| `Milo status <project>` | Reads live PR, CI and review state. Changes nothing. |
| `Milo train <project>` | One Repair, Learn and Launch cycle. |

```text
Milo bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api
Milo launch airflow next
Milo loop https://github.com/owner/repo/pull/123
```

For NemoClaw's `v1` branch, use the [v1 adapter](library/projects/nemoclaw-v1/SKILL.md).

## How the skills fit together

- [milo entrypoint](SKILL.md): load this first.
- [Command contract](library/references/commands.md): scope, routing and completion rules.
- [Delivery workflows](library/references/delivery-commands.md): Autopilot, Loop and Chain.
- [Project adapters](library/projects): repository policies and validation.
- [Default PR review](library/skills/pr-review/SKILL.md): shared review guidance.
- [Playbooks](library/playbooks/index.md): reusable engineering workflows.

## Development

Runtime state lives in the ignored `.milo/` folder. The server binds to
loopback only.

```sh
npm run dev      # hot reload waits for protected work
npm stop         # stop this checkout and its dev supervisor on macOS
npm run check
python3 -m unittest discover -s library/tests -p 'test_*.py'
```

`npm run dev` automatically restarts the server after an unexpected exit,
including SIGKILL. Recovery backs off and stops after five rapid failed attempts;
a source change starts a fresh attempt. Normal reloads wait for protected work
and unsaved state, and interrupted Goals retain their continuation.

See [page responsibilities](docs/page-contracts.md) before changing navigation
or adding controls.

Tokenomics also shows the account-wide Codex budget independently of its project
and date filters. Refresh allowances reads Codex's local app-server account limits
and current-calendar-month token activity without starting a model turn.
Unavailable or stale readings cannot trigger low-allowance protection. Actual quota
failures and the Settings priority-only switch still protect the selected projects
until the next calendar month. Provider account spend is distinct from estimated
Milo run costs.

See [PR recovery and project verification](docs/pr-execution.md) for durable ownership, automatic retries and executable before/after checks.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues as described in
[SECURITY.md](SECURITY.md), not in public issues. Everyone taking part follows the
[code of conduct](CODE_OF_CONDUCT.md).

## License

Milo is licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE)
for copyright information and [third-party notices](THIRD-PARTY-NOTICES.md)
for bundled code, icons, fonts and media.
