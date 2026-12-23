# Mac feature parity

Workspace in the Mac app loads the same HTML, JavaScript, styles, Orbit assets,
API and event stream as the browser. This inventory distinguishes shared
controls, controls exercised by the desktop fixture, and permission or account
flows that need a real desktop session. Native Agent Graph reads a projection of the
same state and opens the full Workspace when deeper controls are needed.

Use `./macos/test-app.sh` to repeat the desktop checks. The generated
`macos/dist/Feature Inventory.md` indexes each registered web action, change,
input and form so additions are visible alongside this workflow inventory.

| Location | Controls checked in source | Desktop exercise |
| --- | --- | --- |
| Global | Main navigation, project picker, running-agent indicators, consistency of project scope, back/forward, reload, appearance picker and connection banners, keyboard controls, sound and reduced motion | All ten routes, light/dark style projection, offline engine feedback |
| Projects | Project cards, health and limits, status gems, sort, lanes, hide/unhide, selection, share, discovery, onboarding, reload, repair, learn, top up and recovery from quota holds | Projects page and Add project dialog |
| Mission Control | Factory chat and active work | Shared web page, native Workspace menu item |
| Resources | Machine usage and capacity | Shared web page, native Workspace menu item |
| Workspace across projects | All-project filter and GitHub allowance meter, issue filters, bulk selection, batch controls and results from the latest week, Repair, Learn, Top up, Launch, Train, progress and Stop | All-project versus project tabs, meter, stale batch expiry and handoff to a specific PR |
| Workspace Issues | Assigned and linked issues, manual refresh, filters and pagination, GitHub links, view matching PR and exact project routing | Tab and scoped PR data |
| Workspace Triage | Search and scan, progress, Stop, screening rationale, shortlist, status filters, expand older runs and delete history | Tab and shared actions |
| Workspace Research and Launch | Select, lookup, recheck, assignment and claim, individual and bulk research, brief, drop, older runs, launch or retry, saved work, commit and publish handoffs, open worktree in Cursor, copy diff and generated messages | Tab, native Cursor handoff and clipboard |
| Workspace PRs | Open/You/Stalled/Waiting/Closed filters, search, sort, pagination, multi-select, Review, Repair, Goal, Autopilot, Chain, testing, queue controls and per-PR permission forms | Same project tabs and counters in Mac and browser, all tabs visible at narrow widths, one-week default closed history and explicit expansion |
| Workspace Agent Graph | PR selector, station states, check lanes and evidence, watch-only states, current-head read, Refresh, next-action dock, explain failures, ask a maintainer, request review, promote draft, rerun gates, view tests | Shared tab and native station/PR selection, with passed-through lane details |
| Journey timeline | Clock/Rounds, span, drag/zoom, failures and replay, commit replay, previous/next and pause, evidence shots, guide simulations, landing animation, music and Whiskers | Shared controls and native SwiftUI flight track; canvas recording and exported video bytes |
| Workspace Map | Code, PR and churn views, range/radius, explorer selection, file and PR details, focus, legend, refresh and repository links | Tab |
| Workspace Review | Requested reviews, links, mode switch, gate matrix, review Journey, draft editing, copy, comment, request changes, approve, inline findings and review history | Tab, scoped clipboard write and external links |
| Workspace Schedules | Add, edit, enable/pause, remove, command choice, timer and scope/permission settings | Tab |
| Workspace Receipts | Print, all time windows and prior years, project scope, sound, share, PNG download, record options, preview, save and cancel | Tab, canvas media and both WebKit download paths |
| Workspace Settings | Contribute/Repair only/Paused, per-project PR slots, review toggle and policy evidence | Tab |
| Pull requests | Tracked PRs, cross-project filters, status cards, search and sort, follow live, add/watch, details, readiness, runs, external references, links and quiet-close flow | Page and synthetic GitHub-link interception |
| Activity | Active agents and batches, history and filters, focus, logs, steering, stop controls, context views and download | Page and actual server report export |
| Shepherd | Summary and time filters, pause/release, review/repair queues, reasons, run controls, Journey and diagnostics | Page and Journey scope |
| Tokenomics | Provider allowance cards and refresh, date/scope filters, costs/tokens, charts, quality, lane status, schedules, compute, benchmark controls and comparisons | Page and shared assets |
| RSI | Findings and PR-linked traces, repair examples, learn and apply, memory review/prune/forget and history | Page |
| Skills | Project and shared catalog, groups, search, more results, document view, standing instructions and copy | Page and shared text-copy behavior |
| Guide | Workflow and policy examples, simulations, play/pause, jump, history and recordings | Page; native Help menu links to it |
| Settings | Connections, setup command copy, account switch, models and reasoning, concurrency, Herdr, keys, quotas, priority projects, workspace folders, tidy, disk Overview/Breakdown with inline cleanup, live open-PR checks, one-click safe cleanup, inactive dependency caches, idle source removal and restoration, protected source confirmation and progress, appearance | Page, fixture settings persistence and native appearance; shared cleanup API and browser workflow tests |
| Platform integration | HTTP(S) and mail links, scoped Cursor file URLs, native text/PNG clipboard, evidence links, downloaded files and recordings, chooser UI, review notifications | Real WebKit delegate tests use isolated pasteboard, URL opener and export destination |
| Native Agent Graph | Native view from the Workspace Agent Graph tab, project picker, PR chips, current station, lane detail, shared themes, reduced motion and chart by station | Tab launch, scoped selection, failed CI state, palette and event connection |

The smoke test uses two fake projects, two PR states and a historical report.
It exercises the platform handoffs with the actual WebKit delegates. Signing
in to GitHub or an agent, starting agent work, publishing, system screen
sharing, notification permissions and the Finder save panel require separate
interactive verification. A page or tab passing the fixture is evidence that
its shared interface is available. Each conditional workflow still uses its
normal prerequisites and authorization.
