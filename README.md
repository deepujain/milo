# Pulsar

**AI Agentic Engineering.**

Bring your projects, pull requests, and engineering skills into one place.
Pulsar helps you choose the next contribution, review and repair changes, and
follow delivery with evidence from GitHub.

Use Pulsar in two ways: a **web interface** for seeing and managing your work,
and **chat commands** for doing the work with your coding agent.

## Two ways to work

| | Web interface | Agent commands |
| --- | --- | --- |
| Where | Local browser at `http://localhost:4317` | ChatGPT with coding tools, Cursor, Codex, or another coding agent |
| Best for | Browsing projects, inspecting PRs, checking progress, reading skills | Onboarding repositories, reviewing, repairing, and creating contributions |
| Execution | Full-page command runner plus local PR review and repair workers | The coding agent in your current task executes the skill instructions |
| Account | Your existing GitHub CLI and Codex sign-ins | Your agent’s existing account and configured model, plus authorized repository access |

Pulsar does not provide a separate model subscription. Agent commands use the
model and tools already available in your chosen agent. You do not need a new
API key for Pulsar when your agent already works through your account; providers
that require API credentials still require their own configuration. Usage counts
against your agent/provider allowance.

The web interface and chat commands share the skill library. They do not
implicitly connect a browser session to a ChatGPT or Cursor conversation.

## Web interface

A local workspace for your real projects and PRs. The top bar has four pages:
**Projects**, **Workspace**, **Pull requests**, and **Activity**, plus icons for
Skills, Guide, theme, font style, and Settings. A pill in the top bar shows the running agent
from any page.

- **Projects:** a card per project with its logo, open PRs against the slot
  limit, merged count, and how many PRs need you. Select a card to open its
  workspace.
- **Workspace:** tick PRs and pick an action from the floating action bar:
  Repair, Loop, Autopilot, Chain, Explain, Reload, or Learn. Each row says
  whose move it is next. The tabs are Pull requests, Live, Receipt and Launch;
  Launch finds, picks, and launches issue work. Choose **All projects** to run
  Reload, Repair, or Learn (or Launch and Train from the Triage and Launch tabs) across
  eligible projects.
- **Receipt:** a receipt printer on the Workspace prints the PRs you merged today,
  yesterday, this week, or all time as a supermarket receipt: lines changed as
  prices, files, checks and commits per item, test and docs shares as tax,
  passing PRs as CI tender, and a barcode of the PR numbers. Every value is real
  GitHub data. Nothing prints until you press the machine's PRINT key: it warms
  up with a keypad self-test, feeds the paper at a register's pace (under about
  20 seconds even for long receipts), chatters, rings up the sale, and tears the
  slip off 3 seconds later (mute it with the speaker button). **Share** shares
  the receipt as `<Project>MergeOMatic.png` for standup, and **Download** saves
  it. **Record** films the machine with its sound: choose Record & Print and the
  machine prints by itself, with no share prompt. The video is drawn right in the
  page at 1080x1920 and always shows the machine and the whole printed receipt,
  scaling down smoothly as the paper grows. Two seconds after the receipt is cut,
  a preview plays the clip; Save downloads `<Project>MergeOMatic.mp4` (or
  `.webm`) at 60 fps, and Cancel discards it. Recording works in current Chrome,
  Edge, Firefox and Safari and never leaves your browser.
- **Pull requests:** Open, Merged, and Closed views across projects with search,
  a "Needs you" filter, and a details drawer with checks, reviews, and local
  review or repair.
- **Activity:** every run on one day-by-day timeline with its report, plus a live
  feed of GitHub updates.
- **Latest evidence:** CI workflow attempts with timestamps and run links,
  CodeRabbit check and review evidence, and clear stale or unavailable states.
  A passed check is not treated as proof that every finding is resolved.
- **Skill library:** browse shared engineering guidance and project-specific
  policies, review instructions, validation steps, and lessons.
- **Live tracking:** refresh GitHub observations, retain saved data during
  failures, and pause requests when rate-limited.
- **Comfortable viewing:** light and dark themes, and a page style menu on the
  T button: Normal, Varsity (stitched letterman patch headings and buttons) or
  Halloween (the same patches in pumpkin colours, with a jack-o'-lantern and
  an occasional bat). Responsive layouts and reduced-motion support.
- **Background music:** the note button next to T plays a short loop made on
  the fly for the page style: calm lo-fi keys for Normal, a stadium march for
  Varsity, and a haunted harpsichord with a theremin for Halloween. It
  crossfades when the style changes, keeps playing across pages, pauses while
  the tab is hidden, and is mixed into Record & Print and Live journey videos. It is off by
  default; a saved "on" starts with your first click.
- **PR journeys:** Issue, then local Repair and Checks, then PR, CI, Review
  and Queue on GitHub, then main, with problems looping back to Repair.
  PRs you merged in the last week follow the open and draft PRs in Live,
  so a landing can be replayed or recorded. Landing at main sprays out
  glowing jack-o-lanterns and bats in Halloween, footballs, stars and pennants
  in Varsity, and gems with a shockwave ring in Normal, which then fly off the
  page. Record on a Live journey starts the replay first and begins the file
  once the orb is back at the first station, so whatever you were doing is
  left out. It saves a 1440p, 60 fps video named like `nemoclaw-pr-12491.mp4`
  with the page music when it is on; in Chrome and Edge the frames are
  composed off the page's main thread so busy moments do not stall the video.
  Interactive previews of Autopilot, Loop, and Chain. Expanding a PR row
  shows its harness: the agent and model of its last run, then the Pulsar skill, the project
  adapter, and the repository skills the run inherits (`AGENTS.md` plus the
  `.agents/skills` the adapter routes to). Real merge celebrations
  require a newly confirmed GitHub merge.

### Start the web interface

Requires Node.js 22+, Git, the GitHub CLI (`gh`), and a local agent CLI: Codex
(default) or the Cursor CLI (`cursor-agent`, installed with
`curl https://cursor.com/install -fsS | bash`). Authenticate `gh` and your agent
(`codex login` or `cursor-agent login`) with the accounts you want to use.

Choose the agent in **Settings > Agent**. With Cursor selected, pick a model
from the list your Cursor account reports (for example a Claude Opus model), or
keep **Cursor default**. Runs show the agent and model they used. Both agents
get the same permissions: read-only work runs Cursor in ask mode, writes run in
Cursor's sandbox, and nothing is pushed unless you allow it for that run. Set
`PULSAR_CURSOR_BIN` if the CLI is not on your `PATH`.

```sh
git clone https://github.com/deepujain/pulsar.git
cd pulsar
npm start
```

Open [localhost:4317](http://localhost:4317). Pulsar finds existing local
checkouts and worktrees before preparing a new checkout. There are no runtime npm
dependencies or frontend build steps.

Project discovery reads `library/projects` and the contribution registry.
GitHub PR tracking uses your authenticated identity. GitLab adapters can appear
in the library, but live GitLab tracking is not implemented.

### Onboard a project

On **Projects**, choose **Add project**, enter a GitHub repository URL, and
select **Onboard project**. The inline panel runs Bootstrap with your local
Codex account, shows the report, and links to the project after discovery.
This sets up project skills; it does not launch a contribution.

### Run commands from the web

Open a project from **Projects**. Its Workspace is organized around three tabs:

- **Pull requests:** tick PRs in the list and choose an action from the action
  bar: Repair, Loop, Autopilot, Chain, Explain, Reload, or Learn. A dialog
  confirms the PRs and permissions before anything starts. Loop and Autopilot
  take one PR; Chain takes two or more and lets you set the order, and the agent
  verifies their dependencies before work. Learn and Reload also accept
  recently closed PRs.
- **Launch:** choose **Find issues** to screen open issues read-only, tick
  the available ones, and **Launch** them.
- **Receipt:** read-only. Pick Today, Yesterday, This week, or All to print your
  merged PRs for the project, or for every tracked project from **All
  projects**. All covers the newest 1000 per project, with checks and file
  shares for the newest 30 per project, and retries GitHub timeouts with
  backoff. Receipts are cached for two minutes (All for ten) and pause while
  GitHub quota is low.

No PR URL entry or project re-selection is needed. Onboarding stays on Projects.
Reports and run history remain below the work area. The project, page, and action
are included in the URL so reloads restore the same view.

The web runner launches your selected local agent (Codex or Cursor) with the
same Pulsar skill instructions used in chat. It does not run inside a ChatGPT or Cursor session.
Pulsar checks an explicit checkout override first, then project skill paths and
existing repositories under `~/nvidia/oss`, `~/workspace`, and
`~/Documents/ChatGPT`. It verifies the upstream or origin remote before reuse.
Only when no matching checkout is found does it prepare a managed clone.
Repairs use isolated worktrees to preserve existing local changes.

Reload and Explain are read-only. Other commands default to local
preparation. Switch on **Push verified repairs to your PR branches** for delivery
work; drafts stay drafts. For projects whose adapter declares
`Draft exit: eligible for opt-in automation after a clean repair`, Repair also
offers **Mark clean drafts ready for review**, which runs `gh pr ready` only
after a pushed, verified, clean repair. Autopilot and
Chain additionally offer explicit landing authorization. These options do not
bypass repository policies, branch protection, or required human review.
A blocked sandbox or missing human action is reported rather than bypassed.

Reports stream into the page and remain in run history. Only one worker can
run at once. Stop interrupts a run; service restarts mark unfinished runs as
interrupted. Runs have a 60-minute limit and do not create recurring jobs.
“Agent finished” means the worker exited successfully; read its report for
verified outcomes and blockers. It does not assert that PRs merged.

The Review, Deep review, and Prepare local repair buttons in the PR details
drawer prepare local work without publication. Journey animations remain previews; choosing a mode tab
alone does not launch execution. Use the project Workspace to start a workflow.

## Chat commands

Load [the Pulsar skill](SKILL.md) into your coding agent, or ask it to read that
file from your checkout. The entrypoint routes to the shared command contract
and the selected project's guidance.

These instructions work directly in a coding-agent conversation, including
ChatGPT environments with repository tools, Cursor, and Codex. The agent needs
access to the Pulsar library, the target checkout, and appropriate GitHub tools.
An ordinary chat without those tools cannot edit repositories or push PRs.
There is no installed `pulsar` shell executable or automatic ChatGPT connector.

### Delivery

| Command | What it does |
| --- | --- |
| `pulsar autopilot <project or PR URL>` | Owns review → repair → re-review → checks. Can land only with explicit merge authority and satisfied repository gates. |
| `pulsar loop <project or PR URL>` | Reviews and repairs in the current task until the revision is clear or an external blocker is identified. Does not auto-merge. |
| `pulsar chain <parent PR URL> <child PR URL>` | Processes dependent PRs in order and revalidates children after parent changes. Each layer keeps its own checks and merge gates. |

`auto pilot` and `auto-pilot` are accepted spellings of `autopilot`.
A project scope covers its authored open PRs; a PR URL targets that PR.
Chain requires real dependencies. It is not a collection of unrelated PRs.

### Contributions and maintenance

| Command | What it does |
| --- | --- |
| `pulsar bootstrap <project> <repository URL>` | Creates or refreshes the project adapter from upstream policies, architecture, and validation guidance. Does not begin contributions. |
| `pulsar repair <project>` | Inspects authored open PRs, repairs contributor-owned review, CI, and conflict issues, validates, pushes authorized fixes, and verifies the result. No new PRs. |
| `pulsar repair all` | Repairs existing PRs across eligible configured projects, including repair-only projects. |
| `pulsar launch <project> next` | Repairs first, selects the next eligible issue, implements and validates it, then publishes at most one authorized contribution within the project's cap. |
| `pulsar launch <project>` | Repairs first, then selects and completes qualified contributions until the live PR cap is reached or eligible work is blocked. |
| `pulsar learn <project>` | Studies PR outcomes and improves project guidance. Does not repair or publish contributions. |
| `pulsar status <project>` | Reads live PR, CI, review, and blocker state. Makes no repository or external-service changes. |
| `pulsar train <project>` | Runs one Repair → Learn → Launch cycle. Does not implicitly merge or create a schedule. |

Launch replaces Fill. The old Fill, replenish, and replinish commands are not
supported and do not silently start Launch. `setup` remains an alternative to
Bootstrap.

### Examples

```text
pulsar bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api
pulsar status gateway-api
pulsar repair gateway-api
pulsar repair all
pulsar launch airflow next
pulsar loop https://github.com/owner/repo/pull/123
pulsar auto pilot airflow
pulsar chain https://github.com/owner/repo/pull/123 https://github.com/owner/repo/pull/124
```

Use a project name or explicit PR URL to keep scope clear. `all` uses configured
eligible projects and their current restrictions. Paused or untracked projects
stay excluded; repair-only projects cannot receive new contributions.

Launch actively selects issues: it checks ownership, existing PRs, overlap,
project relevance, and validation before starting. The live contribution cap is
a limit, not permission to publish weak or duplicate work. Repository rules,
human-authored communication requirements, and review gates still apply.

Commands execute within the current agent task. They do not create recurring
schedules or continue invisibly after the task ends. When maintainer review,
test authorization, credentials, or another external action blocks progress,
Pulsar reports the specific blocker rather than claiming success.

## How the skills fit together

- [Pulsar entrypoint](SKILL.md): load this first.
- [Command contract](library/references/commands.md): scope, routing, and completion rules.
- [Delivery workflows](library/references/delivery-commands.md): Autopilot, Loop, and Chain execution.
- [Project adapters](library/projects): repository-specific policies and validation.
- [Default PR review](library/skills/pr-review/SKILL.md): shared review guidance, supplemented by project skills.
- [Playbooks](library/playbooks/index.md): reusable engineering workflows.

Pulsar is both a skill library and a delivery workspace. The agent reads the
relevant project guidance, performs the requested work, and verifies the result
against the current revision. Reviews, checks, approval, and merge are distinct
states, not interchangeable progress labels.

## Local data and development

Runtime state and isolated worktrees live under ignored `.pulsar/`. Do not
commit credentials or runtime data. The web service binds to loopback; it is
not a hosted multi-user service. Project logos load from external sources;
fonts are bundled locally (Inter, and Graduate for the Varsity and Halloween styles, both
under the SIL Open Font License in `public/fonts/`).

```sh
npm run check
python3 -m unittest discover -s library/tests -p 'test_*.py'
```

### Development

`npm run dev` starts the web interface with hot reload. `npm start` is unchanged.

- Saving `server.js`, a file in `lib/`, or a `public/` module that `server.js`
  imports restarts the server after a short debounce. The browser reconnects
  and reloads so frontend and server code stay in sync.
- Saving a file in `public/` reloads the browser and keeps the URL and scroll
  position. A CSS-only change swaps the stylesheet without a reload.
- A restart never interrupts agent work. If a run or project run is active,
  the supervisor logs `Restart pending: waiting for N runs to finish` and
  restarts once the server reports it is idle. The server also refuses a
  restart request that arrives after a run starts.
- `.pulsar/`, `test/`, `node_modules/`, and editor temp files are ignored.
  Ctrl+C stops the server the same way `npm start` does.

Dev mode is enabled by `PULSAR_DEV=1`, which `npm run dev` sets. Without it
there are no file watchers, no `/api/dev/busy` endpoint, and no reload events.

Pulsar is in active development. A standalone CLI and MCP integration remain
future work. Web commands and chat skills execute through an agent with the
required tools and authorization; unattended scheduling is not enabled by a
command invocation.

## Web UI responsibilities

See [page responsibilities](docs/page-contracts.md) before changing navigation or adding controls. Projects is the overview; Workspace owns execution; Activity owns run history.
