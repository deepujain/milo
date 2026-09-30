# Pulsar page responsibilities

Use this document when deciding where UI belongs. New functionality must fit a
page's purpose; adding a capability does not justify changing the dashboard into
an execution console.

Primary navigation has four pages: Projects, Workspace, Pull requests and
Activity. Skills, Guide, theme and Settings are icon buttons in the top bar. On
narrow screens the four pages move to a bottom bar. Do not add a fifth primary
page without removing one.

| Page | Purpose | Allowed content and actions |
| --- | --- | --- |
| Projects (dashboard) | Understand project health and choose a project | Project cards, PR counts, blockers, last update, project onboarding and navigation. No bulk run form or execution table. |
| Workspace | Execute work in one project or across eligible projects | Scope selector, Pull Requests, New Issues and Receipt tabs, relevant actions, selection, current run progress and Stop. |
| Pull Requests | Find and compare PRs | Cross-project filters, issue links, review/check status, a details drawer with local review/repair, and navigation to project work. |
| Activity | Inspect past and current work | Run history, per-project outcomes, blockers, expandable reports and stopping active work. No launch form. |
| Skills | Inspect guidance | Project and shared skills and references. |
| Settings | Configure connections and preferences | GitHub/Codex connection state, workspace configuration, theme and preferences. |
| Guide | Explain workflows | Short command explanations and examples. |

## Workspace

Scope is visible and survives reload through the URL. With one project selected,
retain its PR and issue workflows. With all projects selected, allow all eligible
projects or a checked subset. Show exclusions before execution and enforce them
again on the server.

- Pull Requests: Fetch Status, Repair and Learn for project batches; existing
  single-project PR actions remain available.
- New Issues: Launch and Train for project batches; discovery and selected-issue
  actions for a single project.
- Selecting PRs reveals a floating action bar. Every action opens a
  confirmation dialog that lists the PRs and permissions; nothing starts on
  selection alone.
- Each PR row states whose move it is next, in plain language.
- Show action names and progress in the relevant rows. Expand details inline.
- Keep results from issue work out of PR work. Historical batch selection belongs
  in Activity. On the Pull requests tab, finished runs appear only in their
  PR rows (multi-PR runs show each PR its own part of the report); a separate
  strip appears only while a run is live or when no listed row owns the run.
- Receipt (`tab=receipt`, optional `day=yesterday|week|all`): read-only. A
  receipt printer prints the connected GitHub user's PRs merged in scope since
  local midnight (Today), during yesterday, since Monday, or at any time (All).
  The tab badge counts PRs merged today; the All chip shows its real count once
  fetched. Data comes from `GET /api/merged`, which runs one batched GraphQL
  search per ten repositories, caches for two minutes, serves saved data when
  GitHub fails, and pauses while quota is low.
  - All (`since=all`) searches newest first and pages 100 at a time with
    cursors, up to GitHub's 1000 search results per project, then prints
    `SHOWING THE NEWEST 1000 ITEMS PER STORE.`. It caches for ten minutes and
    stops early with a note when quota runs low. SHIFT reads `ALL TIME (SINCE
    MON YYYY)` from the earliest merge, and item times include the date. Long
    receipts feed in about 7 seconds; the machine stays at the top of the page
    while the paper scrolls.
  - Store receipt terms are labels; every value behind them comes from GitHub
    or the local clock. The header shows `CONTRIBUTOR <LOGIN>` for the connected
    login. Each item prints its conventional commit type (a revert prints
    RETURN), the first fixed issue, the PR number and `+adds/-dels`. Below that
    come files changed, check runs on the head commit (counted like the PR's
    Checks tab, with skipped runs passing: `84 CHECKS OK` or `82/84 CHECKS`),
    commits, the merge time, and `BAGGED BY` the approvers.
  - Totals: SUBTOTAL is lines added, TAX 1 and TAX 2 are the shares of changed
    lines in tests and docs, TOTAL is lines changed, CI TEND counts PRs whose
    checks passed, CHANGE DUE counts change requests, RETURNS counts reverts and
    YOU SAVED is lines removed. APPROVAL # and REF # are the latest PR's merge
    and head commits. ITEMS SOLD counts merged PRs, and the barcode encodes the
    printed PR numbers.
  - Nothing is invented: no phone line, store, terminal, account or transaction
    numbers. A line whose data is missing is left off; tax lines need the
    complete file list. Store names, slogans and the machine are decoration.
  - Each print is one timeline from the click: 3 seconds of WARMING UP (LCD
    progress bar, blinking PWR light, keypad self-test), the paper feed, then
    `TEAR IN 3`, `2`, `1` and an automatic tear-off. The keypad chases
    unevenly across its 8 keys and flashes all of them just before the feed,
    pulses slowly while printing, and holds steady when ready. Reprint, range
    changes and opening the tab start a new timeline; leaving the tab cancels
    it. The cutter bar tears early during the countdown. Controls are Reprint
    and Print (paper only). Reduced motion skips the warm-up, prints at once,
    and keeps the keys still.
  - Sound is synthesized in the page (no audio files): a rising warm-up hum with
    beeps and soft key clicks, print-head chatter over a motor hum (at most one
    click every 30 ms on long receipts), a feed whirr, a register bell when
    items print, a soft double beep for NO SALE, VOID and RESTART NEEDED, and a
    rip at the tear. It plays only after a click on the tab, a range, Reprint
    or the cutter bar. It never plays for background refreshes or while the
    page is hidden. A suspended audio context resumes on the next press, and a
    closed one is replaced. The speaker button beside PWR mutes it, shows
    "Click to enable sound" while the browser holds audio back, and the choice
    is remembered.
  - Nothing merged prints NO SALE with PAPER OUT on the display. A missing
    endpoint (server older than the page) prints a VOID slip asking for a
    restart; a GitHub failure prints a VOID slip asking for a reprint.
  - The receipt and its print output never name the app.
- Display the publish permission explicitly. Do not grant merge authority.
- The push option states that drafts stay drafts. Repair offers "Mark clean
  drafts ready for review" only when the project adapter allows draft exit
  automation; it is off by default and needs push permission.

## State and detail rules

- Loading: show a loading state until data arrives; never claim zero results
  while an operation is still running.
- Empty: explain what is absent and the relevant next action on that page.
- Errors: new failures appear as red toasts and remain in the affected run or
  project details. Reloading must not replay historical failures as new errors.
- Progress: keep each project's run and report separate; preserve results and
  honest interrupted/stopped states after a restart.
- Details: use expandable rows for reports; reserve dialogs for action setup
  and the side drawer for PR details.
- Colour: gem tones carry meaning everywhere. Amethyst is running, emerald is
  done, topaz needs you, ruby is broken, sapphire is information.
- Read-only pages must not start repairs or contributions through navigation.

## Change acceptance

Check the dashboard remains an overview, Workspace scopes and tabs survive reload,
Activity has history without execution forms, controls remain usable on narrow
screens, and navigation alone never launches a run.
