---
name: explain-product-impact
description: Write or revise PR and patch descriptions that explain the user problem, before-and-after behavior, and product value in natural, evidence-backed language. Use whenever Starfighter creates or materially rewrites a contribution description.
---

# Explain product impact

Write for a product-minded reviewer who wants to understand the purpose of the
change before its implementation details.

Repository policy, the current PR template, required headings, maintainer
direction, disclosure rules, and exact validation requirements remain
authoritative. Use this skill to shape the narrative inside that contract,
never to replace or omit it.

- Read the issue or discussion, relevant linked issues, and a parent epic when
  it clarifies the original problem or intended outcome.
- Lead with the problem people face, what changes for them, and why it matters.
  Describe previous and proposed behavior in plain language.
- Connect each material technical change to a user, operator, developer, or
  maintainer consequence. For internal work, explain the real engineering or
  operational benefit instead of inventing an end-user claim.
- Distinguish intended outcomes from behavior actually verified by tests,
  reproduction, CI, or manual evidence.
- Define an unfamiliar term briefly when it is necessary. Add one concrete
  example when it makes the behavior easier to picture.
- Explain tests and supporting fixes in terms of how they protect the main
  outcome. Keep exact commands and limits required by the project.
- Use concise, conversational, issue-specific prose. Remove stock agent
  phrasing, marketing language, repeated sentence scaffolding, and mechanical
  summaries of the diff. Vary structure naturally while keeping facts precise.
- Include current status only when the template, reviewer, or task needs it.

Before publishing, read the description once as the contributor. It should
sound like a person explaining a problem they understand, while remaining
truthful, technically specific, and compliant with every required disclosure.
Natural prose is never a reason to conceal tool use when a project requires it.

Example: "If a command ran but its response was lost, retrying through another
route could run it twice. This change uses one standard route and reports
uncertainty clearly, making operations more predictable."
