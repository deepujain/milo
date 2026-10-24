# kokoro

![kokoro](docs/screenshots/kokoro.png)

**AI Agentic Engineering.**

Bring your projects, pull requests, and engineering skills into one place.
kokoro helps you choose the next contribution, review and repair changes, and
follow delivery with evidence from GitHub.

Use kokoro in two ways: a **web interface** for seeing and managing your work,
and **chat commands** for doing the work with your coding agent.

## Two ways to work

| | Web interface | Agent commands |
| --- | --- | --- |
| Where | Local browser at `http://localhost:4317` | ChatGPT with coding tools, Cursor, Codex, or another coding agent |
| Best for | Browsing projects, inspecting PRs, checking progress, reading skills | Onboarding repositories, reviewing, repairing, and creating contributions |
| Execution | Full-page command runner plus local PR review and repair workers | The coding agent in your current task executes the skill instructions |
| Account | Your existing GitHub CLI and Codex or Cursor sign-ins | Your agent’s existing account and configured model, plus authorized repository access |

kokoro does not provide a separate model subscription. Agent commands use the
model and tools already available in your chosen agent. You do not need a new
API key for kokoro when your agent already works through your account; providers
that require API credentials still require their own configuration. Usage counts
against your agent/provider allowance.

The web interface and chat commands share the skill library. They do not
implicitly connect a browser session to a ChatGPT or Cursor conversation.

## Web interface

A local workspace for your real projects and PRs. The top bar has four pages,
**Projects**, **Workspace**, **Pull requests** and **Activity** (a bottom bar on
narrow screens), plus icons for **Skills**, **Guide**, light or dark theme, the
page style menu (T), music, and **Settings** (your avatar). A pill in the top
bar shows the running agents from any page and opens Activity.

### Projects

A card per project with its logo, open PRs against the slot limit, merged
count, how many PRs need you, and tags such as Repair only, Paused, Outside
queue or GitLab · not tracked. The greeting row counts merged PRs, open PRs, PRs
that need you and running agents; each opens the matching view.

![Projects page](docs/screenshots/projects.png)

- **On fire** marks a project where one of your PRs merged, or a maintainer
  commented on or reviewed one of your open PRs, in the last 7 days. **Stale**
  marks a project where every PR you sent was closed without merging; Top up,
  Launch and Train skip it.
- Sort by **Most merged**, **Needs you** or **A–Z**.
- **Share** downloads a PNG of the dashboard.
- **Discover** searches GitHub for popular AI and AI agent repositories with
  recent activity, ranked by how many outside contributors' PRs maintainers
  merged in the last 30 days and how quickly. **Add** fills that repository
  into Add project. Read-only; results are kept for 6 hours.
- **Add project** onboards a GitHub repository (see below).
- Tick cards to run **Reload**, **Repair**, **Learn**, **Top up**, **Launch** or
  **Train** across them.
- A callout appears when GitHub sync pauses for rate limits.

### Workspace

Pick a project, or **All projects**, from the scope picker. The header shows the
repository, last sync, slot usage, **Refresh**, **Skills** and the project's
policy chips. The tabs are:

- **Issues:** open issues assigned to you or that your PRs close or mention,
  filtered **All**, **With a PR** or **No PR yet**, each with its PR and that
  PR's state.

  ![Workspace Issues tab](docs/screenshots/workspace-issues.png)
- **Triage:** screens open issues read-only and ranks them. Its journey
  (Listed, Screened, Ruled out, Research) shows why issues were ruled out, and
  the Next bar sends the rest to the Research tab. Each triage run shows its
  harness and can be stopped.

  ![Workspace Triage tab](docs/screenshots/workspace-triage.png)
- **Research:** research and launch issue work. **Pick an issue** looks up an
  issue by number or URL. Each issue follows a journey (Research, You, Launch);
  issues Triage shortlisted wait at Research. Research writes a brief, you
  **Move forward**, and Launch builds and tests it in a worktree and opens the
  PR, which continues in Live and Pull requests. The launch dialog can assign
  the issue to you and, where the project allows it, post a claim comment you
  write first.

  ![Workspace Research tab](docs/screenshots/workspace-research.png)
- **Live:** every open PR at its real stage on one journey, with PRs in motion
  first and problems looping back to Repair. The stations are Issue, Repair
  (the change and the local checks, one loop), Commit (the pre-commit,
  commit-message and post-commit hooks, signatures and sign-off), Push (pre-push
  hooks, mergeability and the pull ref), then CI, Images and CodeRabbit, which
  a push starts together: each of the three still running glows, and any of
  them opens its own lanes when clicked. The PR is opened
  once, so it is a marker over Push rather than a station. Hook lanes list the
  hooks the repository's `.pre-commit-config.yaml` declares at each stage. Local
  checks and hooks kokoro has no record of, because another agent or a terminal
  ran them, are left out rather than shown as missing. CI and
  Images show one lane per workflow job (matrix shards as one lane), including
  jobs an earlier run had that have not started yet and workflows waiting for
  approval; CodeRabbit shows one lane, its actionable findings, which are its
  open threads on the head. PR Advisor starts after CI is green and shows one
  lane per job its run created, plus open threads from people or other bots. E2E shows the runs selected and dispatched for
  this PR, each split into Docker and Podman jobs. Approval (human review, branch protection and reviewer
  follow-up) and Land. Hooks come from the `git commit` and `git push`
  that kokoro runs; a commit or push with `--no-verify` reads as hooks skipped.
  Dispatched E2E runs are workflow runs whose name contains the PR number and
  that started after the head was pushed. A run on the head itself counts for
  that commit; one started from the default branch is matched by PR number and
  start time, and says so. Each run is named after the jobs only it ran, and a
  failure in a job every run shares is reported as setup, not a test failure.
  Other failures name their phase (runtime assertions, image build or
  cleanup), and each run lists how many jobs passed, failed, ran, queued or
  were skipped. When other PRs in the repository run dispatched E2E and this
  head has none, E2E reads as not run yet. A failure in CI E2E also turns the
  E2E station red. Station counts leave skipped checks out and name them after
  the count. The live poll reads every page of a PR's checks; if the list is
  still cut short, or a run source could not be read, the PR says the list is
  incomplete and its activity is unknown instead of "nothing is running".
  Captions say what each PR waits on, from GitHub data.
  The action bar offers the next step (Mark ready for review, Repair, Loop,
  Request review, Add comment, or **Why is it failing**). PRs you merged in the
  last week follow, so a landing can be replayed or recorded. Expanding a PR
  shows its harness: the agent and model of its last run, the kokoro skill, the
  project adapter and the repository skills it inherits.

  ![Workspace Live tab](docs/screenshots/workspace-live.png)

  The station diagram shows where the PR stands: each station's state and
  count, the stations a push runs together, and the PR's marker at its current
  station.

  ![Station diagram](docs/screenshots/stations.png)

  Below it, the Agent Timeline shows each Goal round and the time spent per
  station, with the totals (Repair, CI, Images, PR Advisor, CodeRabbit, E2E
  and Idle) across the top. **Clock** draws each round as a row on one clock;
  **Rounds** makes each round a column with the stations as rows.

  ![Agent Timeline, Clock view](docs/screenshots/timeline-clock.png)

  ![Agent Timeline, Rounds view](docs/screenshots/timeline-rounds.png)
- **Pull requests:** filter **Open**, **Needs you**, **Waiting on others** or
  **Recently closed**. Each row says whose move it is next, with readiness, CI
  and a stalled tag. Tick PRs and pick an action: **Repair**, **Loop**,
  **Autopilot**, **Chain**, **Gather evidence**, **Explain**, **Reload** or
  **Learn**. A dialog confirms the PRs and permissions before anything starts.

  ![Workspace Pull requests tab](docs/screenshots/workspace-prs.png)
- **Review:** maintainer reviews of other people's PRs (see
  [PR reviews](#pr-reviews)).
- **Receipts:** the MERGE-O-MATIC 40 prints your merged PRs (see
  [Receipts](#receipts)).

With **All projects**, Workspace shows Launch (the Research tab's batch form),
Live, Pull requests and Receipts.
Pull requests runs Reload, Repair or Learn across projects; Launch runs Top up,
Launch or Train.

### PR reviews

The Review tab lists PRs that request your review, with **Review**,
**Re-review** or **Review again**, and **Review by link** for any PR URL in the
project.

![Workspace Review tab](docs/screenshots/workspace-review.png)

- **Mode:** **Autopilot** reviews each new request and posts its decision as you;
  **Copilot** drafts the review for you to read, edit and post; **Off** only
  notifies you. Neither mode merges or approves your own PRs.
- **Review as:** **Auto** (Sr. Software Engineer by default, Principal Engineer
  for risky paths such as credentials, policy, dependencies, CI or large
  changes), **Sr. Software Engineer** or **Principal Engineer**. Both levels
  approve under the same rule: every gate green, the proof holds, and no
  review area failed.
- **PR Review Journey:** eight stations. **Requested**, **Checkout**, **PR
  gates** (the project's CI groups, merge state, signatures, bots and
  unresolved findings, as GitHub shows them and as the review confirmed),
  **Code review** (files read and a verdict per review area), **Reproduce &
  verify** (the proof by kind of change, such as reproduced on base then fixed
  on head, plus the checks run), **Agent Decision**, **Human in Loop**
  (what you chose to post) and **Outcome** (what GitHub recorded). Click a
  station to see its lanes. The verify tally counts each check once by state,
  so a test that reproduces a defect reads as "defect reproduced", never as a
  pass, and one failed acceptance criterion among five fails the step.
- **Readiness matrix:** a side drawer listing every step and check, its status,
  what the review agent reported, and the evidence.
- **Harness:** the review level, agent and model, and a summary chip that
  expands to every kokoro doc and skill the run read, tagged kokoro, Adapter,
  Project or Yours.
- **Comment:** the input for the author's coding agent, in the shape of
  Google's code review guide and Conventional Comments: the verdict as the
  first line, a sentence or two on why, one labelled line per item
  (`issue (blocking)`, `suggestion (non-blocking)`, `chore (blocking)` for a
  step such as updating the branch, `note:` for anything not verified), and a
  one-line `Tested:`. A CI failure the base also has names the exact check and
  the upstream PRs that fix it. kokoro adds any unverified item the comment
  leaves out as a `note:` line. Items about a changed line are inline
  comments on that line, with a suggested change when the fix is small; you
  can edit or drop each one before posting, and one that is not on a changed
  line is added to the comment as `file:line` text.
- **Posting:** Post comment, Request changes and Approve are three separate
  GitHub reviews; the recommended one is highlighted. Before posting, kokoro
  rereads the PR, refuses if the head changed, and asks you to tick a box when
  the review's own evidence disagrees with the action, CI changed since the
  review, or the comment leaves out an item the author can act on. Afterwards it reads the review back and flags it if GitHub recorded
  something else.
- **Review again:** reruns a PR under the current rules from its Reviews row or
  the post bar. Nothing is posted until you choose to, even with Autopilot on.

### Receipts

The MERGE-O-MATIC 40 prints your merged PRs for the last **Week**, **Month** or
**Quarter**, a calendar **Year**, or **All** time, for the project or every
tracked project. Lines changed are prices; files, checks and commits are listed
per item; test and docs shares are tax; passing PRs are CI tender; the barcode
encodes the PR numbers. Every value is real GitHub data, and the receipt never
names the app. PRs closed without merging print as returns, and reviews you
gave on other people's PRs print as **Reviews given**; neither counts toward
the total.

<img src="docs/screenshots/workspace-receipts.png" alt="Workspace Receipts tab with a printed receipt" width="600">

Nothing prints until you press **PRINT**: the machine warms up, feeds the paper
at a register's pace (under about 20 seconds even for long receipts), and tears
the slip off. Mute its sound with the speaker button. **Share** shares the
receipt as `<Project>MergeOMatic.png`, and **Download** saves it. **Record**
films the machine with its sound: choose Record & Print and it prints by itself.
The video is drawn in the page at 1080x1920 and 60 fps, previews after the tear,
and saves as `<Project>MergeOMatic.mp4` (or `.webm`). Nothing leaves your
browser.

### Pull requests

Every PR you authored across projects, as **Open** (with a **Needs you** filter),
**Merged** or **Closed · not merged**, with a project picker and search (press
`/`). **Quiet 30+ days** lists open PRs at least 30 days old with nothing from
anyone but you, people or bots, in the last 30 days; tick them to close them
with a prefilled comment and a summary of your effort on each. **Track a PR**
adds one by URL. The details drawer shows checks, head and
diff size, the next step with **Open in workspace**, a readiness table with
**Mark ready for review** or **Request review**. The table lists its rows under
the same stations as Live, so both show the same evidence: a failed or
unfinished dispatched E2E run blocks after promotion even when every attached
check is green, and changes requested on an earlier commit read as **Re-review
needed**, not a clear handoff. Dispatched E2E, E2E in CI and container images
are **Qualification** gates: branch rules may not require them, but a failure
blocks after promotion (never draft exit). The summary shows four separate
facts: ready for review or draft, qualification, approval and merge state, so
the non-draft state (shown as Published) never reads as proof that everything
passed. Local
checks, hooks and reviewer follow-up are advisory rows and never go into the
handoff comment; with no kokoro run on the PR they read **No kokoro evidence**,
because checks run elsewhere are not visible to kokoro. A green CodeRabbit row
says when its review skipped or filtered files. Each selected E2E is listed by
the test it ran; one whose last run was on an earlier head reads as not rerun
on this head and keeps the PR not ready. A check category whose required jobs
passed still reads Running while another of its jobs runs. The drawer also has **Decide for me** findings,
the harness, and a **Quick local check** (**Review**, **Deep review** or
**Local repair**). Latest evidence covers CI attempts with run links and
CodeRabbit state; a passed check is not treated as proof that every finding is
resolved.

![Pull requests page](docs/screenshots/pull-requests.png)

### Activity

Every run on one day-by-day timeline, filtered by project and by **All runs**,
**Running** or **Needs a look**. Expand a run for its journey, agent report and
**Stop**. **Report .txt** downloads the report and **Full log .txt** downloads
the full agent log: the prompt, every message, and every command with its whole
output, with tokens redacted. Runs from before full logging download the steps
kokoro kept, marked partial. A side feed shows live GitHub updates.

![Activity page](docs/screenshots/activity.png)

### Skills, Guide and Settings

- **Skills:** browse kokoro core, references, playbooks, integrations, each
  project's adapter and skills, and run notes, with search (press `/`).
- **Guide:** interactive previews of the Live journey (Autopilot, Loop, Chain)
  and the PR Review Journey (Autopilot, Copilot), what each workflow does, and
  copyable chat commands.
- **Settings:** GitHub connection; the agent (**Codex** or **Cursor**, with a
  Cursor model picker); theme, page style and **Reduce motion**; the local
  checkout path for a project; and a link to the skill library.

| Skills | Guide | Settings |
| --- | --- | --- |
| ![Skills page](docs/screenshots/skills.png) | ![Guide page](docs/screenshots/guide.png) | ![Settings page](docs/screenshots/settings.png) |

### Style, sound and celebrations

- **Page styles** on the T button, each in light or dark: Normal; Halloween
  (pumpkin colours, a jack-o'-lantern A, spiders, an occasional bat and a witch
  on the journey); or Crayon (a kid's drawing: ruled paper and crayons in
  light, a chalkboard in dark, with handwritten headings, wobbly hand-drawn
  panels, bunting, a sun (or moon) for the light and dark button, a snail, ladybugs on the journey lanes and a
  paper plane for the orb).
- **Music** on the note button: a short loop made on the fly for the style
  (lo-fi keys, a haunted harpsichord or a toy piano). Off by default; it
  keeps playing across pages and is mixed into recordings.
- **Celebrations:** a PR landing at main sprays colourful candies, lollipops
  and a few gems (Normal), jack-o'-lanterns and bats (Halloween), or crayons
  and stars (Crayon). An approved review sprays candies too (pumpkins at
  Halloween, crayons in Crayon). Real celebrations
  need a newly confirmed GitHub merge or approval.
- **The cat** lives on the Live timeline. It walks and hops along the round
  bars, hangs off a bar's end and drops to one below, and scrolls the timeline
  to check rounds out of view. Now and then it slips out of the timeline and
  comes back on one of its nine lives. Tap it for the paw menu of tricks and
  moods; the trick it is doing shows in a caption over its head.

  | Paw menu | Trick caption | Hanging on | Nine lives |
  | --- | --- | --- | --- |
  | ![Cat paw menu](docs/screenshots/cat-ring.png) | ![Cat trick caption](docs/screenshots/cat-caption.png) | ![Cat hanging off a bar](docs/screenshots/cat-hang.png) | ![Cat back on its nine lives](docs/screenshots/cat-nine-lives.png) |
- **Record** on a Live journey replays it and saves a 1440p, 60 fps video named
  like `nemoclaw-pr-12491.mp4`.
- Responsive layouts and reduced-motion support throughout.

### Live tracking

GitHub observations refresh in batches, keep saved data during failures, and
pause while rate-limited. Review requests can raise a desktop notification
while the tab is hidden.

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
`KOKORO_CURSOR_BIN` if the CLI is not on your `PATH`.

```sh
git clone https://github.com/deepujain/kokoro.git
cd kokoro
npm start
```

Open [localhost:4317](http://localhost:4317). kokoro finds existing local
checkouts and worktrees before preparing a new checkout. There are no runtime npm
dependencies or frontend build steps.

### First run setup

A fresh install opens **Set up kokoro**, five short steps:

1. **Tools**: checks Node.js, Git, the GitHub CLI sign-in, and a coding agent.
   **Check again** reruns the checks after you fix something.
2. **Agent**: Codex or Cursor, with an optional Cursor model.
3. **Git identity**: the name and email agents commit and sign off with. Both
   start from your git config, and editing them here does not change it.
4. **Checkouts**: the folder that holds your clones, such as `~/code`.
5. **Projects**: an optional checklist of the projects the library already
   knows. A fresh install starts with none, and you can add or discover more
   later.

Your answers are saved as a profile in your local state. Library skills write
personal details as placeholders (`{{you.name}}`, `{{you.email}}`,
`{{you.github}}`, `{{you.checkouts}}`, `{{you.home}}`), and kokoro fills them
from the profile when it shows a skill or starts an agent. Scripts in
`library/scripts` read the same values from `KOKORO_NAME`, `KOKORO_EMAIL`,
`KOKORO_GITHUB`, and `KOKORO_CHECKOUTS`, falling back to your git config and
`gh` login. The **You** card in **Settings** shows the profile and can run setup
again. Set `KOKORO_SETUP=off` to skip the wizard, for example in tests.

Project discovery reads `library/projects` and the contribution registry.
GitHub PR tracking uses your authenticated identity. GitLab adapters can appear
in the library, but live GitLab tracking is not implemented.

### Onboard a project

On **Projects**, choose **Add project**, enter a GitHub repository URL, and
select **Add project**. The inline panel runs Bootstrap with your selected
agent, streams the report, and links to the project after discovery.
This sets up project skills; it does not launch a contribution.

### Run commands from the web

Open a project from **Projects** and use its Workspace tabs (see above). A few
rules apply to every action:

- Every action opens a dialog that lists the PRs or issues and the permissions
  before anything starts; selecting rows alone starts nothing.
- Loop and Autopilot take one PR; Chain takes two or more, lets you set the
  order, and the agent verifies their dependencies before work. Learn and
  Reload also accept recently closed PRs.
- **Explain** says what a PR does in plain words, and **Why is it failing**
  compares each failing check with the same check on the base branch.
- **Gather evidence** runs the live checks a reviewer asked for on this machine
  and posts the results on the PR; it does not change the PR's code.
- **Decide for me** reads a stalled PR and suggests its next step, with findings
  you can send as a review request or a repair.
- Write actions offer **Run with full access**, off by default, for tests that
  need other processes, ports or files outside the checkout.
- Receipts are read-only, cached for two minutes (longer ranges for ten), and
  pause while GitHub quota is low.

No PR URL entry or project re-selection is needed. Onboarding stays on Projects.
Reports and run history remain below the work area. The project, page, and action
are included in the URL so reloads restore the same view.

The web runner launches your selected local agent (Codex or Cursor) with the
same kokoro skill instructions used in chat. It does not run inside a ChatGPT or Cursor session.
kokoro checks an explicit checkout override first, then project skill paths and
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

Reports stream into the page and remain in run history. Up to three agents can
run at once. Stop interrupts a run; service restarts mark unfinished runs as
interrupted. Runs have a 60-minute limit and do not create recurring jobs.
“Agent finished” means the worker exited successfully; read its report for
verified outcomes and blockers. It does not assert that PRs merged.

The Review, Deep review, and Local repair buttons in the PR details
drawer prepare local work without publication. Journey animations remain previews; choosing a mode tab
alone does not launch execution. Use the project Workspace to start a workflow.

## Chat commands

Load [the kokoro skill](SKILL.md) into your coding agent, or ask it to read that
file from your checkout. The entrypoint routes to the shared command contract
and the selected project's guidance.

These instructions work directly in a coding-agent conversation, including
ChatGPT environments with repository tools, Cursor, and Codex. The agent needs
access to the kokoro library, the target checkout, and appropriate GitHub tools.
An ordinary chat without those tools cannot edit repositories or push PRs.
There is no installed `kokoro` shell executable or automatic ChatGPT connector.

### Delivery

| Command | What it does |
| --- | --- |
| `kokoro autopilot <project or PR URL>` | Owns review → repair → re-review → checks. Can land only with explicit merge authority and satisfied repository gates. |
| `kokoro loop <project or PR URL>` | Reviews and repairs in the current task until the revision is clear or an external blocker is identified. Does not auto-merge. |
| `kokoro chain <parent PR URL> <child PR URL>` | Processes dependent PRs in order and revalidates children after parent changes. Each layer keeps its own checks and merge gates. |

`auto pilot` and `auto-pilot` are accepted spellings of `autopilot`.
A project scope covers its authored open PRs; a PR URL targets that PR.
Chain requires real dependencies. It is not a collection of unrelated PRs.

### Contributions and maintenance

| Command | What it does |
| --- | --- |
| `kokoro bootstrap <project> <repository URL>` | Creates or refreshes the project adapter from upstream policies, architecture, and validation guidance. Does not begin contributions. |
| `kokoro repair <project>` | Inspects authored open PRs, repairs contributor-owned review, CI, and conflict issues, validates, pushes authorized fixes, and verifies the result. No new PRs. |
| `kokoro repair all` | Repairs existing PRs across eligible configured projects, including repair-only projects. |
| `kokoro launch <project> next` | Repairs first, selects the next eligible issue, implements and validates it, then publishes at most one authorized contribution within the project's cap. |
| `kokoro launch <project>` | Repairs first, then selects and completes qualified contributions until the live PR cap is reached or eligible work is blocked. |
| `kokoro learn <project>` | Studies PR outcomes and improves project guidance. Does not repair or publish contributions. |
| `kokoro status <project>` | Reads live PR, CI, review, and blocker state. Makes no repository or external-service changes. |
| `kokoro train <project>` | Runs one Repair → Learn → Launch cycle. Does not implicitly merge or create a schedule. |

Launch replaces Fill. The old Fill, replenish, and replinish commands are not
supported and do not silently start Launch. `setup` remains an alternative to
Bootstrap.

For NemoClaw's Rust/OpenTofu development line, use the separate
[v1 chat adapter](library/projects/nemoclaw-v1/SKILL.md), for example
`kokoro launch nemoclaw-v1 next`. It targets `v1` and shares NemoClaw's
repository-wide PR limit. The web dashboard currently retains the main adapter;
it has no separate v1 project card or branch-scoped selection.

### Examples

```text
kokoro bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api
kokoro status gateway-api
kokoro repair gateway-api
kokoro repair all
kokoro launch airflow next
kokoro loop https://github.com/owner/repo/pull/123
kokoro auto pilot airflow
kokoro chain https://github.com/owner/repo/pull/123 https://github.com/owner/repo/pull/124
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
kokoro reports the specific blocker rather than claiming success.

## How the skills fit together

- [kokoro entrypoint](SKILL.md): load this first.
- [Command contract](library/references/commands.md): scope, routing, and completion rules.
- [Delivery workflows](library/references/delivery-commands.md): Autopilot, Loop, and Chain execution.
- [Project adapters](library/projects): repository-specific policies and validation.
- [Default PR review](library/skills/pr-review/SKILL.md): shared review guidance, supplemented by project skills.
- [Playbooks](library/playbooks/index.md): reusable engineering workflows.

kokoro is both a skill library and a delivery workspace. The agent reads the
relevant project guidance, performs the requested work, and verifies the result
against the current revision. Reviews, checks, approval, and merge are distinct
states, not interchangeable progress labels.

## Local data and development

Runtime state and isolated worktrees live under ignored `.kokoro/`. Do not
commit credentials or runtime data. The web service binds to loopback; it is
not a hosted multi-user service. Project logos load from external sources;
Inter is bundled locally under the SIL Open Font License in `public/fonts/`;
Crayon's handwritten headings use faces already on the system.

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
- `.kokoro/`, `test/`, `node_modules/`, and editor temp files are ignored.
  Ctrl+C stops the server the same way `npm start` does.

Dev mode is enabled by `KOKORO_DEV=1`, which `npm run dev` sets. Without it
there are no file watchers, no `/api/dev/busy` endpoint, and no reload events.

kokoro is in active development. A standalone CLI and MCP integration remain
future work. Web commands and chat skills execute through an agent with the
required tools and authorization; unattended scheduling is not enabled by a
command invocation.

## Web UI responsibilities

See [page responsibilities](docs/page-contracts.md) before changing navigation or adding controls. Projects is the overview; Workspace owns execution; Activity owns run history.
