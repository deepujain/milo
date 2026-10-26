# Kokoro

**Kokoro** (心, Japanese): heart, mind and spirit; the core of a thing.<br>
Pronounced *KOH-koh-roh* (/ko̞ko̞ɾo̞/), three even syllables with a light tapped *r*.

![Kokoro](docs/screenshots/kokoro.png)

**AI Agentic Engineering.**

Kokoro brings your projects, pull requests and engineering skills into one
place. It helps you pick the next contribution, review and repair changes, and
follow each PR to main with evidence from GitHub.

Use it two ways: a **web interface** to see and manage your work, and **chat
commands** to do the work with your coding agent. Both share one skill library.

| | Web interface | Chat commands |
| --- | --- | --- |
| Where | `http://localhost:4317` | Cursor, Codex, ChatGPT with coding tools, or another coding agent |
| Best for | Browsing projects, watching PRs, reading skills | Onboarding, reviewing, repairing and creating contributions |
| Account | Your GitHub CLI and Codex or Cursor sign-ins | Your agent's own account and model |

Kokoro has no model subscription of its own. Work runs on the agent and
account you already use, and counts against that allowance.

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
- **PR Journey:** every open PR at its real stage, with the next step in the action bar.

  ![Workspace Live tab](docs/screenshots/workspace-live.png)
- **Pull requests:** your PRs by whose move it is; tick them to Repair, Loop, Autopilot, Chain and more.

  ![Workspace Pull requests tab](docs/screenshots/workspace-prs.png)
- **Review:** reviews of other people's PRs (see [PR reviews](#pr-reviews)).
- **Receipts:** prints your merged PRs (see [Receipts](#receipts)).

#### Stations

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

The Review tab lists PRs that request your review. Kokoro reviews them and
drafts the comment; you decide what gets posted.

![Workspace Review tab](docs/screenshots/workspace-review.png)

- **Mode:** **Autopilot** posts its decision, **Copilot** drafts it for you, **Off** only notifies.
- **Review as:** Sr. Software Engineer or Principal Engineer, or **Auto** to pick by risk.
- **Journey:** Requested, Checkout, PR gates, Code review, Reproduce & verify, Agent Decision, Human in Loop and Outcome.
- **Posting:** Comment, Request changes or Approve. Kokoro rereads the PR first and refuses if the head changed.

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

![Pull requests page](docs/screenshots/pull-requests.png)

### Activity

Every run on one timeline, filtered by project and state. Expand a run for its
journey, report and **Stop**, or download its report and full log.

![Activity page](docs/screenshots/activity.png)

### Skills, Guide and Settings

- **Skills:** browse Kokoro's guidance and each project's adapter and skills.
- **Guide:** previews of each workflow and copyable chat commands.
- **Settings:** GitHub connection, agent and model, theme and style, checkout paths.

| Skills | Guide | Settings |
| --- | --- | --- |
| ![Skills page](docs/screenshots/skills.png) | ![Guide page](docs/screenshots/guide.png) | ![Settings page](docs/screenshots/settings.png) |

### Style, sound and the cat

- **Page styles:** Normal, Halloween, Crayon or Game, each light or dark.
- **Music:** a short loop for the style, off by default.
- **Celebrations:** a confirmed merge or approval sprays candies, pumpkins or crayons.
- **Record:** saves a Live journey replay as a 1440p, 60 fps video.
- **The cat** comes out in the Game style and goofs around on the Agent
  Timeline whatever the PR is doing. The bars are planks on springs: a landing
  shoves a bar down and tips it toward the end the cat landed nearer, it
  rocks back past level, wobbles a few times smaller each time and settles,
  sagging a little under the cat while it stands there. Every step jiggles
  it and a wave runs along it from under its feet; the cat leans with it. It hops between bars, climbs the
  timeline's upright lines like ropes (down to let go onto the bar below, or
  up onto the bar above), and scrolls to rounds out of view. It never falls
  out for good: a drop past the bottom lands it back on the nearest bar, and
  it loses no life. It shares its time
  evenly between three places, staying a good while in each before moving on:
  the PR journey's stations, the timeline's bars (where it often heads for an
  edge and scrolls the rounds left or right), and the row of PR chips below
  the timeline, which it drops down to and leaps back up from. The PR chips
  and the stations' pills are loose chips (the key's boxes and the header's
  controls are perches that stay put): landing knocks one down and along, each step nudges it, and from the
  end of one the cat shoves the next, which knocks the rest of the row on
  before they all slide back home. Moving a chip changes nothing it stands
  for. The stations hang on the journey's line like beads on a rope: each one
  it lands on bounces and tugs its neighbours, and at some it stops to swat
  the station about and haul the line down, dragging the stations either side
  out of place. The page scrolls up and down to follow it, unless you have
  just scrolled yourself; then it makes for whichever place is in view and
  plays there. Left alone, the stations spring back home. Tap it for its next
  trick (a caption names it) and double-click it to hear the PR's status line.
  Double-click anywhere else to drop a fish there: it falls onto the surface
  below, and the cat smells it, meows that it is hungry and heads there,
  dropping down between the key's boxes when it has to. It eats the fish in a
  few bites, says it was yummy with a happy meow and hearts, does a trick, and
  says the PR's line.
  With the music on, the cat meows, mews and chirps with real recorded cat
  meows (public domain), played a little higher or lower each time, and makes
  a soft breath as it jumps, a pat as it lands and a crunch for each bite. Tricks and its line get
  short phrases in the style's own instrument, on the beat, and the loop plays
  quietly underneath so all of these stay clear. With the music off it is
  silent. Nothing pops up around it: **Nap** is in the menu beside the
  timeline's **Play game** button, which turns the Rounds view into a course:
  jump the bars with Space, eat the food, and each PR is a stage.

  | Cat menu | Trick caption | Hanging on | Nine lives |
  | --- | --- | --- | --- |
  | ![Cat menu under Play game](docs/screenshots/cat-menu.png) | ![Cat trick caption](docs/screenshots/cat-caption.png) | ![Cat hanging off a bar](docs/screenshots/cat-hang.png) | ![Cat back on its nine lives](docs/screenshots/cat-nine-lives.png) |

## Get started

Requires Node.js 22+, Git, the GitHub CLI (`gh`) and a coding agent CLI: Codex
(default) or Cursor (`cursor-agent`). Sign in to `gh` and your agent first.

```sh
git clone https://github.com/deepujain/kokoro.git
cd Kokoro
npm start
```

Open [localhost:4317](http://localhost:4317). There are no npm dependencies or
build steps.

A fresh install opens **Set up Kokoro**: tools, agent, git identity, checkout
folder and projects. Your answers stay in local state. Set `KOKORO_SETUP=off`
to skip it.

To add a project, choose **Add project** on Projects and enter its GitHub URL.
Kokoro writes the project's adapter; it does not start a contribution.

## How runs work

- Every action opens a dialog that lists the PRs and permissions first; nothing starts from selection alone.
- Reload and Explain are read-only. Other actions prepare work locally and push only when you allow it for that run.
- Repairs run in isolated worktrees, so your local changes are safe.
- Up to three agents run at once. Stop interrupts a run.
- Kokoro never bypasses branch protection, required reviews or repository policy. A missing human step is reported, not worked around.

## Chat commands

Load [the Kokoro skill](SKILL.md) into your coding agent. The agent needs the
Kokoro library, the target checkout and GitHub tools.

| Command | What it does |
| --- | --- |
| `Kokoro autopilot <project or PR>` | Review, repair, re-review and checks. Lands only with explicit merge authority. |
| `Kokoro loop <project or PR>` | Reviews and repairs until clear or blocked. Never merges. |
| `Kokoro chain <parent PR> <child PR>` | Works dependent PRs in order. |
| `Kokoro bootstrap <project> <repo URL>` | Writes the project adapter. |
| `Kokoro repair <project or all>` | Fixes review, CI and conflict issues on your open PRs. |
| `Kokoro launch <project> [next]` | Repairs first, then picks issues and opens PRs within the project's cap. |
| `Kokoro learn <project>` | Studies PR outcomes and improves project guidance. |
| `Kokoro status <project>` | Reads live PR, CI and review state. Changes nothing. |
| `Kokoro train <project>` | One Repair, Learn and Launch cycle. |

```text
Kokoro bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api
Kokoro launch airflow next
Kokoro loop https://github.com/owner/repo/pull/123
```

For NemoClaw's `v1` branch, use the [v1 adapter](library/projects/nemoclaw-v1/SKILL.md).

## How the skills fit together

- [kokoro entrypoint](SKILL.md): load this first.
- [Command contract](library/references/commands.md): scope, routing and completion rules.
- [Delivery workflows](library/references/delivery-commands.md): Autopilot, Loop and Chain.
- [Project adapters](library/projects): repository policies and validation.
- [Default PR review](library/skills/pr-review/SKILL.md): shared review guidance.
- [Playbooks](library/playbooks/index.md): reusable engineering workflows.

## Development

Runtime state lives in the ignored `.kokoro/` folder. The server binds to
loopback only.

```sh
npm run dev      # hot reload; waits for running agents before restarting
npm run check
python3 -m unittest discover -s library/tests -p 'test_*.py'
```

See [page responsibilities](docs/page-contracts.md) before changing navigation
or adding controls.
