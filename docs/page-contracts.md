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
| Workspace | Execute work in one project or across eligible projects | Scope selector, Pull Requests and New Issues tabs, relevant actions, selection, current run progress and Stop. |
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
