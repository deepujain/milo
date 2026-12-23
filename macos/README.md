# Milo for macOS

Milo for macOS starts a bundled local engine or reuses an existing one.
Choose **Workspace → Open in Browser** for the same projects and running work. Workspace has the same scope selector,
tabs and GitHub allowance meter. It remembers the last selected project for
the next session. Recently closed starts with one week of history. Open PRs
remain visible in their selected scope at any age.

Inside the Workspace **Agent Graph** tab, **Native view** opens the live track and
work by station in SwiftUI and Charts. **Open workflow** takes you to the
selected PR's full timeline, replay, recording and actions.

Core Graphics renders the page artwork for Normal, Aura, Crayon
and Whiskers in light and dark. The Mac app caches each rendered variant and
applies it across Workspace pages. The native Agent Graph also uses the artwork
and draws its track in SwiftUI Canvas with details for each style.
The navigation rail expands over the page so revealing its labels keeps the
current table or chart in place.

## Build and run

Building requires macOS 14 or newer, Swift 6 and a Git checkout.
The first build downloads checksum-pinned Node.js and GitHub CLI releases for
Intel and Apple silicon. From the root of the Milo checkout, run

```sh
./macos/build-app.sh
open 'macos/dist/Milo.app'
```

The bundle is ad hoc signed for local development. Move it to Applications
and open it. The engine and web UI are included. No checkout, separate Node.js
installation or Terminal session is required to open Milo. Git, a GitHub
account and the chosen agent are still needed for repository work.

The app checks for Milo on `127.0.0.1:4317` before starting the bundled
engine. A terminal-started engine retains its own state and keeps running
when Milo quits. If the app started the engine, quitting stops it and can
interrupt active work. The standalone engine keeps its own projects and
settings under `~/Library/Application Support/Milo/engine`, with startup
output in `~/Library/Application Support/Milo/engine.log`. App updates
preserve runtime data, customized skills and factory settings. To use a
custom port, launch the executable with `MILO_MAC_PORT` set to that port.
Each custom port uses a separate standalone workspace.

For a configured source installation, choose **Workspace → Use Existing Milo Setup…**
and select the trusted Milo checkout containing `server.js` and `.milo/state.json`.
On the next launch Milo uses its bundled Node.js to run that checkout directly.
The project history and settings stay in place. **Use Bundled Setup** switches
back on the next launch. The selection applies to the default port.

Press **⌘⌥L** to toggle the server console. It follows the last 128 KiB of
the app-launched server's standard output and errors. Turn off Follow to pause
and select text. A separately launched server keeps its output in Terminal.

The app icon uses a still of the live hyperspace header. The desktop fixture
can recapture that frame from WebKit:

```sh
MILO_MAC_HYPERSPACE_IMAGE="$PWD/macos/Resources/Hyperspace.png" ./macos/test-app.sh
```

## Code layout

| Location | Responsibility |
| --- | --- |
| `server.js`, `lib/` | The existing engine and API. It owns state, permissions, PR actions, schedules, Shepherd and agent execution. |
| `public/` | The shared Workspace, all workflows and recording controls, theme tokens, and the versioned read-only Journey projection. |
| `Sources/MiloMac/App/` | Window, menus, keyboard shortcuts, appearance controls and connection state. |
| `Sources/MiloMac/Appearance/` | Core Graphics artwork for each appearance, rendered off the main actor and cached for Workspace and Journey. |
| `Sources/MiloMac/Web/` | WebKit integration, loopback navigation, browser links, file dialogs, downloads and review notifications. |
| `Sources/MiloMac/Journey/` | Typed Journey data, theme colors, SwiftUI station and lane views, animated track and Swift Charts. |
| `Resources/`, `Scripts/`, `Tests/` | Bundle metadata, app icon generator and the desktop smoke test. |

The Journey projection calls the same code that resolves Workspace entries and
stations. It passes only the fields the native views display. Native station
details hand off to the shared Workspace at the selected PR and station. Native
appearance follows the same light, dark and Auto settings and the four page
styles. Appearance is stored per app, as it is per browser profile.

[Feature parity](PARITY.md) lists the controls by page and separates checks
performed by the Mac fixture from the release tests that involve real
accounts and system permissions.

### Native client architecture

Keep the engine as the source of truth for contributions, checks, quotas and
agent permissions. Add versioned API projections for native pages, with
separate requests for opened reports, logs and timeline evidence. The native
client can then maintain lightweight summaries and apply event updates by
stable project, PR and run IDs.

Put persistent navigation and project scope in the app shell. Each feature
owns its SwiftUI views, typed view state and workflow actions. Use lazy lists
and tables for work queues, Swift Charts for Tokenomics, and Canvas for the
animated Journey track. Keep playback and recording state in Journey so a
refresh of a PR or a station cannot restart an animation.

Use the parity inventory as the acceptance checklist for each page. Compare
both clients against the same engine fixture, including project permissions,
loading and error states, keyboard navigation and actions that only appear
under certain conditions. Workspace needs matching scoped tabs, the GitHub
allowance meter, and the one-week closed-history default with expansion.

### Verification

Run `./macos/test-app.sh` in a macOS desktop session to check all ten pages and
ten project Workspace tabs against an isolated Milo engine. The test
covers Journey, settings persistence, the Mac clipboard and link handoffs,
native evidence preview, saved images, a server report, and an actual canvas
recording. It generates `dist/Feature Inventory.md` from the shared web
control registries.

Run `./macos/test-app.sh --performance` to benchmark page and tab switches
with 32 projects, 525 PRs and 3,661 historical runs. The benchmark reports
click-handler time and time to the next WebKit animation-frame callback.

## Mac App Store

The local bundle is a development build. Apple requires a sandboxed,
self-contained Mac App Store bundle and reviews how it installs or runs code.
The bundled engine runs in a Node process that invokes Git, GitHub CLI and
installed agent CLIs across user worktrees. Store distribution needs a release
design for that boundary. Evaluate a sandbox-aware engine with explicit access
to selected workspaces against a native client for a separately hosted engine.
Whichever route qualifies, keep the same workflow API and revalidate every
existing capability in the signed release. See
[Apple App Review Guidelines §2.4.5](https://developer.apple.com/app-store/review/guidelines/#hardware-compatibility).
