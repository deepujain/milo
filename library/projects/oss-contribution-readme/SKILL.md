---
name: oss-contribution-readme
description: Create or update a polished contribution matrix with linked project names, official logos, verified PR or patch counts, open and merged status, optional featured-project details, and LinkedIn-ready intro copy. Use when the user wants to update contribution counts in README.md, refresh the OSS matrix, refresh contribution counters, create a GitHub profile README, standalone OSS portfolio repo, contribution table with logos, public PR counts, tracker patch submissions, featured project table, or reusable open-source contribution showcase.
---

# OSS Contribution README Skill

Also apply the shared OSS contribution quality protocol in
[../../references/contribution-quality.md](../../references/contribution-quality.md)
for source-of-truth checks, evidence, and public artifact quality. This skill's
README-specific rendering and portfolio rules override the shared protocol when
they conflict.

## Purpose

Create a public-facing README that accurately presents a contributor's
open-source history. Optimize for correctness, clean rendering on GitHub,
durable links, visible logos, and text that can be reused in LinkedIn or a
personal portfolio.

## Execution Guardrails

- **Verify before claiming.** Confirm PR, patch, star, fork, and tenure numbers
  from public sources or the user's supplied tracker output before writing them.
- **Keep public artifacts clean.** Do not include private tool names,
  generated-by notes, hidden workflow details, or agent provenance in the
  README, commit messages, branch names, or public prose.
- **Use durable links.** Prefer official project URLs, GitHub repos, Apache logo
  service assets, project docs, or official organization avatars. Avoid fragile
  image search URLs and expiring assets.
- **Design for screenshots.** Keep table labels short, use compact logos,
  avoid crowded prose inside a single cell, and switch to HTML tables when
  Markdown wrapping makes logo/name pairs look bad.
- **Do not inflate status.** Count merged PRs only when GitHub or the upstream
  tracker shows acceptance. Closed alone is not merged, but repository-specific
  landing bots may close an accepted PR without populating GitHub's `mergedAt`.
- **Respect mixed contribution types.** If GitHub PRs and tracker patches are
  combined, use neutral wording such as "Contributions" in prose and explain
  the mix only when needed.

## Inputs, Outputs, and Preconditions

| Type | Content |
| --- | --- |
| Inputs | Contributor name, GitHub username, target README path, project list, optional tracker URLs, preferred intro wording, optional featured projects |
| Outputs | `README.md` contribution sections (Starfighter repo) or standalone `README.md` (profile/showcase repos) with intro, contribution matrix, linked logos, verified counts, totals, and optional featured contribution table |
| Evidence | Count commands or source URLs, earliest contribution date for tenure claims, logo source links, `git diff --check` result |

Preconditions: `gh` is authenticated when GitHub counts need live verification;
the user supplies non-GitHub tracker URLs or enough detail to find them; network
access is available for current counts, logos, stars, forks, or docs.

Templates for logo cells, intro, matrix, featured table, and LinkedIn copy live
in [references/templates.md](references/templates.md); read it when writing new
sections or copy.

## Step 1: Gather Scope

Capture or infer: display name and GitHub username; README target, usually a
profile repo or standalone showcase repo; projects for the main matrix;
non-GitHub contribution systems such as JIRA, Bugzilla, mailing-list patches,
or project-specific trackers; featured projects that need more context than
counts (creator role, ecosystem listing, tech stack, stars/forks, or problem
solved); sorting preference: project name by default, or count descending when
the user wants an impact-ranked table.

If the target repo should contain only a README, do not add generated data files,
screenshots, caches, or scripts unless the user explicitly asks.

## Step 2: Verify Counts

Do not rely on visual GitHub page counts alone. Use `gh` or the GitHub app.

```bash
gh pr list --repo OWNER/REPO --author USERNAME --state all --limit 1000 \
  --json number,state,mergedAt,labels,url,title,createdAt
```

- `PRs Created`: all returned PRs for that author in that repo.
- `Open PRs`: PRs with `state == "OPEN"`.
- `Merged PRs`: PRs with non-null `mergedAt`, plus PRs accepted through a
  verified repository-specific landing workflow.

PyTorch is a known exception to the classic GitHub merge signal. PyTorchBot
lands approved changes and closes the source PR, so `mergedAt` can remain null.
For `pytorch/pytorch`, count a closed PR as merged when it carries the `Merged`
label and the timeline contains PyTorch merge-bot landing evidence. Verify the
label and bot comments or landed commit before counting it; do not treat every
closed PyTorch PR as merged.

For a contributor-wide earliest public PR:

```bash
gh search prs --author USERNAME --sort created --order asc --limit 20 \
  --json repository,number,title,createdAt,state,url
```

Use this to verify claims such as "more than a decade." As of the current date,
the earliest verified public contribution must be at least 10 years old. If the
evidence is exactly near the boundary, state the exact date instead of rounding.

For non-GitHub trackers: use the tracker query URL supplied by the user when
possible; count visible submitted tickets or patches from that query; link the
count to the query or issue list; track open and merged/accepted status only
when the tracker exposes it. Map `OPEN`, `RESOLVED`, `FIXED`, or `CLOSED`
carefully and say when a status is not equivalent to GitHub merged.

## Step 3: Choose Logos and Links

Priority: (1) official project site or docs logo; (2) official repo asset on the
default branch; (3) foundation logo service, especially Apache
`https://apache.org/logos/res/...`; (4) official GitHub organization avatar;
(5) text-only project link when no clear logo is available.

- Link the project name to the official project site or repository.
- Link the count cell to the contributor PR list or tracker query.
- Use `height="18"` for logos in tables unless the user asks for larger visuals.
- Add descriptive `alt` text, for example `Apache Hadoop logo`.
- If a white logo disappears on GitHub's white background, use a dark variant,
  icon-only variant, official avatar, or text-only fallback.
- Avoid underlined-looking custom CSS; GitHub strips most CSS anyway.

## Step 4: Write the README

When the matrix includes tracker patch submissions, either rename the section
to `Open Source Contributions`, or add one short sentence before the table that
says the matrix includes GitHub PRs and tracker-based patch submissions.

Do not over-explain obvious columns. Avoid long definitions such as "PRs Created
means PRs created" in the README.

Use a separate featured/additional table for projects where the story matters
more than PR counts. Keep featured rows factual. If a role ended at a previous
employer, use wording like "creator, architect, and maintainer while at Company"
only when the user wants the employment context included.

For LinkedIn captions, write short, warm prose. Do not add inflated claims,
unverifiable impact, or a long project dump unless the user asks.

## Step 5: Validate and Finish

```bash
git diff --check -- README.md
```

Also check: counts match the latest verified data; totals equal the visible
rows; project names link to official sites or repos; count cells link to
contributor PR lists or tracker queries; logos render on a white background;
logo/name pairs do not wrap awkwardly; featured cells are split into columns;
public text contains no private tool attribution or generated-by language.

If working in the Starfighter repo and the user wants the update published, commit only
the `README.md` contribution table sections and directly related skill/template
files. For other target repos, commit only `README.md` and directly related
files. Leave unrelated dirty files untouched.

Publishing rule: requests such as "update contributions", "update the
contribution matrix", and "refresh contribution counters" mean update the
`## starfighter-Assisted Contributions` and `## Non-starfighter Contributions` sections
in `README.md` after validation.
