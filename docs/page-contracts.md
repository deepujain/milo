# kokoro page responsibilities

Use this document when deciding where UI belongs. New functionality must fit a
page's purpose; adding a capability does not justify changing the dashboard into
an execution console.

Primary navigation has four pages: Projects, Workspace, Pull requests and
Activity. Skills, Guide, theme, page style and Settings are icon buttons in the
top bar. The T button opens the page style menu (`public/style-menu.js`):
Normal (default), Halloween or Crayon. The choice is saved on the device under
`kokoro-style` (retired `classic` and `varsity` values read as Normal) and applied by
`public/theme.js` before first paint as `data-style` on the root.
Halloween's palette, jack-o'-lantern and bat live in `public/halloween.css` and
`public/halloween.js`; Crayon's paper and chalkboard palettes, doodles, snail and
paper plane live in `public/crayon.css` and `public/crayon.js`. Light and dark stay on their
own button. The music button after T (`public/music.js`) toggles a WebAudio
loop for the current style, scheduled ahead on the audio clock with no audio
files. It shows a note, a slashed note when off, and equalizer bars while
playing (still under reduced motion), with `aria-pressed` and a "Music on" or
"Music off" label. It is off by default, saved under `kokoro-music`, and a
saved on waits for the first click or key press. `app.js` makes the engine once,
outside `render()`, so it keeps playing across pages and re-renders; a style
change crossfades, and a hidden tab suspends it. It shares one AudioContext
with the receipt machine. On
narrow screens the four pages move to a bottom bar. Do not add a fifth primary
page without removing one.

| Page | Purpose | Allowed content and actions |
| --- | --- | --- |
| Projects (dashboard) | Understand project health and choose a project | Project cards, PR counts, blockers, last update, project onboarding and navigation. Share downloads a full-page PNG of the dashboard (logos inlined through a fixed host allowlist; toasts and the Share button left out). No bulk run form or execution table. |
| Workspace | Execute work in one project or across eligible projects | Scope selector, Triage, Research (Launch across projects), Live and Pull Requests tabs, then Review and Receipts, relevant actions, selection, current run progress and Stop. |
| Pull Requests | Find and compare PRs | Cross-project filters, issue links, review/check status, a details drawer with local review/repair, and navigation to project work. |
| Activity | Inspect past and current work | Run history, per-project outcomes, blockers, expandable reports and stopping active work. No launch form. |
| Skills | Inspect guidance | Project and shared skills and references. |
| Settings | Configure connections and preferences | GitHub/Codex connection state, workspace configuration, theme, page style and preferences. |
| Guide | Explain workflows | Short command explanations and examples. |

## Workspace

Scope is visible and survives reload through the URL. With one project selected,
retain its PR and issue workflows. With all projects selected, allow all eligible
projects or a checked subset. Show exclusions before execution and enforce them
again on the server.

- Pull Requests: Reload, Repair and Learn for project batches; existing
  single-project PR actions remain available.
- Launch (Research for a single project): Launch and Train for project
  batches; research and selected-issue launches for a single project.
- Selecting PRs reveals a floating action bar. Every action opens a
  confirmation dialog that lists the PRs and permissions; nothing starts on
  selection alone.
- Each PR row states whose move it is next, in plain language.
- Show action names and progress in the relevant rows. Expand details inline.
- Keep results from issue work out of PR work. Historical batch selection belongs
  in Activity. On the Pull requests tab, finished runs appear only in their
  PR rows (multi-PR runs show each PR its own part of the report); a separate
  strip appears only while a run is live or when no listed row owns the run.
- Live (`tab=live`): read-only. One journey for every open PR in the project's
  Open filter (All projects: every tracked project's open PRs). A PR is in
  motion when it has a running or recent kokoro run, or a local worktree with
  activity within 2 hours. Older unpushed work reads `saved locally`, not in
  motion. A finished run that pushed nothing and reported every PR blocked or
  tooling shows `Blocked` (`Blocked · access` for GitHub SSO, credential or
  scope errors) with the agent's reason in Activity, the run card and Live,
  whatever the process exit code was. In-motion PRs come first, then idle PRs by most recent update. Every
  PR sits at its real stage from existing data; idle chips are dimmed with an
  `idle 7h` hint, idle captions read like `Idle for 7h. 1 check failing on the
  pushed head.`, and the orb never travels to an idle PR. The header reads
  `2 open PRs in NemoClaw, 1 in motion.`; the tab badge reads `2 in motion`
  (title `2 open PRs in motion`), so it is not read as agents; the dashboard's
  `agents running` counts kokoro runs only. Captions name what a PR waits on,
  from GitHub data only: `Label Checker failed on the pushed head.` (two
  names, then `A and 2 more`; each name links to the check's details URL or
  the PR's checks tab) and `Checks are green. Waiting for review from
  NAT-developers.` (requested users and teams), else `Waiting for maintainer
  review.` Chips show `Label Checker failed` or `awaiting NAT-developers`.
  When the next step belongs to a maintainer or reviewer (`maintainerAsk` in
  `public/pr-status.js`), the caption gets an `Add comment` button that opens
  an editable suggested comment: add required labels when a label check is the
  only failure, approve CI workflows, re-review after fixes, or review after 3
  quiet days. `Post comment` posts it with `gh pr comment` as the user. A
  posted ask is not suggested again for the same head.
  A finished selected-PR run leaves each PR an agent step (`runNext` in
  `public/live-journey.js`): the agent's fenced `kokoro-prs` `next`, else the
  report's own `Next Action Item` cell for that PR, else a sandbox block named
  beside the PR. It is stored on the PR with the head and GitHub state it was
  judged on (`agentStateKey`) and shown only while both are unchanged:
  `Retry Repair` (opens the Repair dialog), `Blocked upstream` or `Waiting on a
  maintainer` (a note with the report's reason), or a suggested comment. The
  detail line reads `blocked by kokoro, nothing pushed` or `blocked upstream,
  nothing pushed` for those outcomes.
  The detail line gives the last run's outcome for this PR when kokoro's run
  record shows it (`runOutcome` in `public/live-journey.js`): `Last Repair 4m
  ago: nothing to fix.`, `pushed 2 commits`, `fixed locally, not pushed`,
  `blocked, nothing pushed`, `nothing pushed`, `failed` or `stopped`. Pushes
  come from the head before and after the run plus one compare of commits made
  during it; the agent's fenced `kokoro-prs` result is used only when the head
  did not move. Otherwise, and for read-only runs, it keeps `Last kokoro
  Repair run finished 4m ago.` Idle PRs show their last run the same way.
  Chips rotate every 8 s for
  in-motion PRs and 5 s for idle ones until the user picks one. Status comes
  from `GET /api/live-activity`: one batched GraphQL query (20 PRs per request,
  in-motion PRs first, with requested reviewers and check links in the same
  query) cached for a minute and paused while quota is low, never per-PR
  polling. The empty state appears only when there are no open PRs.
  The journey has eight stations: Issue, Repair and Checks (local), then PR,
  CI, Review and Queue (on GitHub), then main. Problems loop back to Repair
  from where the problem was: a merge conflict at PR, red CI, or
  review feedback (`journeyTrouble` in `public/pr-status.js`, saved per PR as
  `run.prTrouble` when a write run starts). After a pushed repair, the stations
  of the first pass stay lit, the arc back to Repair is solid, the PR station
  reads `pushed 1 commit` and CI reads `16/16 passed`. A draft sits at CI with
  `draft · mark ready` (at PR when it has no CI yet) and Review reads `mark
  ready first`. The first time a PR is shown after the page loads, its ticket
  replays the trip: a quick first pass, the repair lap when there was one, then
  where it is now. Fresh data during a replay waits for it, and chips do not
  rotate until it ends. The ticket shows the PR total before the repair, the
  repair's own diff back at Repair (`run.prSize`, `prResults[].repairDiff`),
  then the total now. When CI has failed and no run is active, Explain sits
  before Repair: `GET /api/prs/:id/explain` compares each failing check with the
  same check on the base branch head and reads the last Repair verdict for this
  exact commit, then says whether another Repair is worth running.
  The Autopilot (draft first), Loop (ready first) and Chain previews use the
  same stations.
- Receipt (`tab=receipt`, optional `day=yesterday|week|all`): read-only. A
  receipt printer prints the connected GitHub user's PRs merged in scope since
  local midnight (Today), during yesterday, since Monday, or at any time (All).
  The tab badge counts PRs merged today; the All chip shows its real count once
  fetched. Data comes from `GET /api/merged`, which runs one batched GraphQL
  search per ten repositories, caches for two minutes, serves saved data when
  GitHub fails, and pauses while quota is low.
  - All (`since=all`) searches newest first with cursors, up to GitHub's 1000
    search results per project, then prints `SHOWING THE NEWEST 1000 ITEMS PER
    STORE.`. Only the first page (the newest 30 per project, two projects per
    request) carries check runs and file lists; older pages are light (50 at a
    time, three projects per request) and print `CHECKS AND FILE SHARES COVER
    THE NEWEST 30 PER STORE.`. It caches for ten minutes and stops early with a
    note when quota runs low. SHIFT reads `ALL TIME (SINCE MON YYYY)` from the
    earliest merge, and item times include the date.
  - GitHub timeouts (HTTP 502, 503 or 504, or a dropped connection) are retried twice with backoff (1 s, then
    2 s): a batch is split so the failing project is asked alone, then its page
    is halved. Partial GraphQL answers keep the data that came back. A project
    that still fails is left out with `SOME ITEMS ARE MISSING. GITHUB DID NOT
    ANSWER EVERY PAGE.`; the request fails only when nothing was answered.
    Errors are named for what happened: a bad range is a 422 input error
    (`THIS REGISTER CANNOT PRINT THAT RANGE.`), a timeout says GitHub took too
    long, a sign-in failure says to run `gh auth login`, and other failures
    return 502 with GitHub's reason.
  - Store receipt terms are labels; every value behind them comes from GitHub
    or the local clock. The header shows `CONTRIBUTOR <LOGIN>` for the connected
    login. Each item prints its conventional commit type (a revert prints
    RETURN), the first fixed issue, the PR number and `+adds/-dels`. Below that
    come files changed, check runs on the head commit (counted like the PR's
    Checks tab, with skipped runs passing: `84 CHECKS OK` or `82/84 CHECKS`),
    commits, the merge time, and `BAGGED ✓ BY` the approvers, with a green check
    printed only for approving reviews.
  - Totals: SUBTOTAL is lines added, TAX 1 and TAX 2 are the shares of changed
    lines in tests and docs, TOTAL is lines changed, CI TEND counts PRs whose
    checks passed, CHANGE DUE counts change requests, RETURNS counts reverts and
    YOU SAVED is lines removed. APPROVAL # and REF # are the latest PR's merge
    and head commits. ITEMS SOLD counts merged PRs, and the barcode encodes the
    printed PR numbers; its label lists the first 5, then `...`. When only some
    items have complete file lists, tax covers those and prints `TAX ON n OF m
    ITEMS`.
  - Nothing is invented: no phone line, store, terminal, account or transaction
    numbers. A line whose data is missing is left off; tax lines need the
    complete file list. Store names, slogans and the machine are decoration.
  - Nothing prints on its own. Loading the page, opening the tab, changing the
    range or a live refresh leaves an empty slot with `READY` and `PRESS PRINT`
    plus the item count and line totals on the LCD. Printing starts only from
    the PRINT key on the machine, beside the speaker and PWR. A range change
    clears a torn slip back to READY; leaving the tab cancels a print.
  - Each print is one timeline from the PRINT press: 3 seconds of WARMING UP
    (LCD progress bar, blinking PWR light, keypad self-test), the paper feed,
    then `TEAR IN 3`, `2`, `1` and an automatic tear-off. The keypad chases
    unevenly across its 8 keys and flashes all of them just before the feed,
    pulses slowly while printing, and holds steady when ready. The cutter bar
    tears early during the countdown. Reduced motion skips the warm-up, prints
    at once, and keeps the keys still.
  - The feed runs at a register's pace: 120 to 250 ms per line for the first
    40 lines, with small variation, a short pause at each blank section row,
    and 1 second for the barcode. Longer receipts speed up toward 40 ms a line
    so a whole print stays under about 20 seconds. Like a thermal head, each
    line inks all at once across its full width, as a quick 80 to 140 ms wipe
    from top to bottom (the barcode over its whole second), so no character is
    ever cut sideways. The page follows the paper
    as it prints; scrolling, touching or pressing a key stops following.
  - The machine and paper sit directly on the page background, with no box
    around them, and show at 75% (CSS `zoom`, as if the browser were zoomed
    out) so more of the paper is in view as it feeds. The toolbar and the rest
    of the app keep their size; below 600 px wide, and in browsers without
    `zoom`, they show at full size. There is no note under the machine: the
    range, restart and error states read on the LCD and the slip.
  - Record (before Share) films the machine and its paper as a video. It opens
    a "Record the machine" dialog with a Machine sound switch that follows
    mute, and Cancel or Record & Print. The machine's mute covers only its own
    sounds; when music is on, it is mixed into the recording and unlinked when
    the recording ends. There is no screen capture and no
    browser share prompt: the video is drawn in the page on a fixed 1080x1920
    (portrait) canvas in the page background color, with 5% margins, and
    recorded from `canvas.captureStream(60)` with MediaRecorder. Each frame
    draws the machine with canvas shapes that match the page (nameplate with a
    REC dot, PRINT key and its state, speaker, PWR LED, LCD text and progress,
    keypad lights, slot) and the paper printed so far, using the same line
    renderer as the PNG: finished lines, plus the current line inking from the
    top. It follows the same print job as the page: warm-up, line feed,
    pauses, barcode, and the tear-off, where the slip tears and drops. The
    machine and the whole printed receipt are always in view: the stage scales
    by `min(1, available height / (machine + paper))`, eased ahead of the
    paper so it never jumps, so long receipts get small text and the last
    frame shows the complete receipt. Fonts load before the first frame.
    Record is disabled while a print is running. The only sound is the
    machine's own, tapped from its audio graph; there is no microphone. A
    near-silent source keeps that audio running, so it spans the whole video.
    Once recording starts the dialog closes, the button turns into a red
    pulsing `REC 0:03` with Stop, a red REC dot shows on the nameplate, and the
    PRINT key presses itself 2 seconds later (pressing it sooner by hand also
    works). Recording stops by itself 2 seconds after the tear-off finishes,
    on Stop, at 90 seconds, or when you leave the tab. A "Your recording"
    preview then plays the clip with its name, length and size; Save
    downloads it as `<Project>MergeOMatic.mp4` (MP4 with H.264 and AAC when
    the browser can record it, otherwise WebM with VP9 or VP8 and Opus), and
    Cancel throws it away. The preview fits the window without a scrollbar
    (the video is sized to leave room for the heading, file line and
    buttons); if a very short window needs one, only the dialog body scrolls,
    and the page behind it is locked. A browser without MediaRecorder or
    canvas capture explains itself. Video encodes at 8 to 12 Mbps with a
    detail hint, audio at 128 kbps. Nothing is uploaded, and every track stops
    at the end. The page CSP allows `blob:` media for the preview.
  - Toolbar: the range control, Record, Share and Download; on a phone they
    show icons only. Share draws the receipt to a PNG named
    `<Project>MergeOMatic.png` (`-Yesterday`, `-ThisWeek` or `-All` for other
    ranges; `AllProjects` for the All projects scope) and opens the system
    share sheet when the browser can share files, or downloads it. Download
    always saves the PNG.
    Very long receipts are drawn at a smaller scale so the image stays valid.
  - Sound is synthesized in the page (no audio files): a rising warm-up hum with
    beeps and soft key clicks, print-head chatter over a motor hum (at most one
    click every 30 ms on long receipts), a feed whirr, a register bell when
    items print, a soft double beep for NO SALE, VOID and RESTART NEEDED, and a
    rip at the tear, all in step with the feed. It plays only after a press of
    PRINT or the cutter bar. It never plays for background refreshes or while the
    page is hidden. A suspended audio context resumes on the next press, and a
    closed one is replaced. The speaker button beside PWR mutes it, shows
    "Click to enable sound" while the browser holds audio back, and the choice
    is remembered.
  - Nothing merged prints NO SALE with PAPER OUT on the display. A missing
    endpoint (server older than the page) prints a VOID slip asking for a
    restart; a GitHub failure prints a VOID slip with the reason and asks to
    press PRINT again.
  - The receipt and its print output never name the app.
- Display the publish permission explicitly. Do not grant merge authority.
- The push option states that drafts stay drafts. Repair offers "Mark clean
  drafts ready for review" only when the project adapter allows draft exit
  automation; it is off by default and needs push permission.
- Write actions offer "Run with full access", off by default
  and never applied to read-only runs. Retry Repair turns it on, with a note,
  only when the last run was blocked by the sandbox. The run header shows
  `full access` when it was used.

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

## Detailed behavior

### PR Journey stations

- Repair is one loop: the change and its local checks. Commit covers the pre-commit, commit-message and post-commit hooks, signatures and sign-off. Push covers pre-push hooks, mergeability and the pull ref. Opening the PR is a marker over Push, not a station.
- Hook lanes list the hooks `.pre-commit-config.yaml` declares at each stage. A commit or push with `--no-verify` reads as hooks skipped. Checks and hooks kokoro has no record of are left out, not shown as missing.
- CI and Images show one lane per workflow job (matrix shards as one), including jobs not started yet and workflows awaiting approval. CodeRabbit shows its open threads on the head.
- PR Advisor starts after CI is green and shows one lane per job its run created, plus open threads from people or other bots.
- Dispatched E2E runs are workflow runs whose name has the PR number and that started after the head was pushed. A run from the default branch is matched by PR number and start time, and says so. Each run is named after the jobs only it ran; a failure in a job every run shares is setup, not a test failure.
- When other PRs in the repository run dispatched E2E and this head has none, E2E reads as not run yet. A failure in CI E2E also turns E2E red.
- Station counts leave skipped checks out and name them after the count. If the check list is cut short or a run source could not be read, the PR says so instead of "nothing is running".
- Captions say what each PR waits on, from GitHub data.

### Pull request readiness

- The readiness table uses the same stations as Live, so both show the same evidence.
- Dispatched E2E, E2E in CI and container images are Qualification gates: branch rules may not require them, but a failure blocks after promotion, never at draft exit.
- A failed or unfinished dispatched E2E run blocks even when every attached check is green. A selected E2E whose last run was on an earlier head reads as not rerun and keeps the PR not ready.
- Changes requested on an earlier commit read as **Re-review needed**, not a clear handoff.
- The summary keeps four facts apart: ready for review or draft, qualification, approval and merge state. Published never reads as proof that everything passed.
- Local checks, hooks and reviewer follow-up are advisory and never go into the handoff comment. With no kokoro run on the PR they read **No kokoro evidence**.
- A check category whose required jobs passed still reads Running while another of its jobs runs. A green CodeRabbit row says when its review skipped or filtered files. A passed check is not proof that every finding is resolved.

### PR reviews

- Both review levels approve under one rule: every gate green, the proof holds, and no review area failed. Auto picks Principal Engineer for risky paths such as credentials, policy, dependencies, CI or large changes.
- The verify tally counts each check once by state. A test that reproduces a defect reads as "defect reproduced", never a pass, and one failed acceptance criterion fails the step.
- The comment follows Google's code review guide and Conventional Comments: the verdict first, a sentence on why, one labelled line per item, and a one-line `Tested:`. A CI failure the base also has names the check and the upstream PRs that fix it. Unverified items are added as `note:` lines.
- Items on a changed line post as inline comments, with a suggested change when small; others become `file:line` text.
- Before posting, kokoro refuses if the head changed, and asks for a tick when the evidence disagrees with the action, CI changed since the review, or the comment leaves out an actionable item. Afterwards it reads the review back and flags a mismatch.
- **Review again** reruns under the current rules. Nothing posts until you choose to, even with Autopilot on.

### Receipts

- Lines changed are prices; files, checks and commits are listed per item; test and docs shares are tax; passing PRs are CI tender; the barcode encodes the PR numbers. PRs closed without merging print as returns and reviews given print separately; neither counts toward the total. The receipt never names the app.
- Nothing prints until **PRINT**. Printing takes under about 20 seconds. Record films it at 1080x1920 and 60 fps in the browser; nothing leaves it.
- Receipts are read-only, cached two minutes (ten for longer ranges), and pause while GitHub quota is low.

### Runs

- Loop and Autopilot take one PR; Chain takes two or more in an order you set, and the agent verifies the dependencies. Learn and Reload also accept recently closed PRs.
- **Why is it failing** compares each failing check with the same check on the base. **Gather evidence** runs the checks a reviewer asked for and posts the results without changing code. **Decide for me** suggests a stalled PR's next step.
- **Run with full access** is off by default, for tests that need other processes, ports or files outside the checkout.
- **Mark clean drafts ready for review** appears only for adapters that declare `Draft exit: eligible for opt-in automation after a clean repair`, and runs `gh pr ready` only after a pushed, verified, clean repair.
- kokoro reuses a checkout in this order: an explicit override, project skill paths, then existing repositories under `~/nvidia/oss`, `~/workspace` and `~/Documents/ChatGPT`, after verifying the remote. Only then does it clone.
- Runs have a 60-minute limit and create no recurring jobs. Restarts mark unfinished runs interrupted; a waiting Goal resumes. "Agent finished" means the worker exited cleanly, not that a PR merged.
- Full logs hold the prompt, every message and every command with its output, with tokens redacted. Older runs download the steps kept, marked partial.

### Setup and development

- Library skills write personal details as `{{you.name}}`, `{{you.email}}`, `{{you.github}}`, `{{you.checkouts}}` and `{{you.home}}`; kokoro fills them from the profile. Scripts read `KOKORO_NAME`, `KOKORO_EMAIL`, `KOKORO_GITHUB` and `KOKORO_CHECKOUTS`, falling back to git config and the `gh` login.
- Set `KOKORO_CURSOR_BIN` when the Cursor CLI is not on `PATH`. Read-only work runs Cursor in ask mode; writes run in its sandbox.
- `npm run dev` (`KOKORO_DEV=1`) restarts on server changes and reloads the browser on `public/` changes. With a run active it logs `Restart pending` and waits until idle.
- Launch replaces Fill; the old Fill and replenish commands do not start Launch. GitLab adapters can exist, but live GitLab tracking is not implemented.

## Change acceptance

Check the dashboard remains an overview, Workspace scopes and tabs survive reload,
Activity has history without execution forms, controls remain usable on narrow
screens, and navigation alone never launches a run.
