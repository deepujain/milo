#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Full single-pass Warp Speed sweep prompt for a scheduled tick.
# Used by sweep-continuation-loop.sh — one e2e pass per tick, no bash pre-step.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.warpspeed"
PROJECT="${1:?usage: sweep-tick-prompt.sh <skillspector|nemoclaw|inspect-ai|hadoop|airflow|superset>}"
REASON="${2:-scheduled}"
PRIVATE_GUIDANCE="$STATE/private/$PROJECT.md"

if [[ "$PROJECT" == "nemoclaw" ]]; then
  echo "NemoClaw tracking is disabled by user request; no Launch or Repair performed." >&2
  exit 0
fi

case "$PROJECT" in
  skillspector)
    CONT="$ROOT/automations/continuation/skillspector-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/skillspector/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/skillspector/references/queue-policy.md"
    LEARNING="$ROOT/projects/skillspector/references/learning-log.md"
    ;;
  nemoclaw)
    CONT="$ROOT/automations/continuation/nemoclaw-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/nemoclaw/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/nemoclaw/references/queue-policy.md"
    LEARNING="$ROOT/projects/nemoclaw/references/learning-log.md"
    ;;
  inspect-ai)
    CONT="$ROOT/automations/continuation/inspect-ai-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/inspect-ai/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/inspect-ai/references/queue-policy.md"
    LEARNING=""
    ;;
  hadoop)
    CONT="$ROOT/automations/continuation/hadoop-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/apache/hadoop/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/apache/hadoop/references/queue-policy.md"
    LEARNING=""
    ;;
  airflow)
    CONT="$ROOT/automations/continuation/airflow-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/apache/airflow/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/apache/airflow/references/queue-policy.md"
    LEARNING="$ROOT/projects/apache/airflow/references/learning-log.md"
    ;;
  superset)
    CONT="$ROOT/automations/continuation/superset-sweep-and-replenish.md"
    PROJECT_SKILL="$ROOT/projects/apache/superset/SKILL.md"
    QUEUE_POLICY="$ROOT/projects/apache/superset/references/queue-policy.md"
    LEARNING=""
    ;;
  *)
    echo "unknown project: $PROJECT" >&2
    exit 1
    ;;
esac

cat <<EOF
Warp Speed train — COMPLETE Repair → Learn → Launch for project "${PROJECT}" (${REASON} tick).
This is ONE end-to-end PR Train pass. It does not create a schedule or merge PRs.
This full-cycle prompt is not used for Repair or read-only Status.

## Read and apply (in order)
1. ${ROOT}/warpspeed/SKILL.md and ${ROOT}/references/commands.md — command scope, router and completion gate
2. ${ROOT}/playbooks/contribution-queue.md — all steps: maintain, learn, replenish
3. ${ROOT}/references/contribution-quality.md
4. ${ROOT}/references/sweep-output-contract.md — reload the current canonical readiness matrix and presentation contract on every tick
5. ${ROOT}/references/sweep-image-card.md — optional image presentation when explicitly requested
6. ${PROJECT_SKILL} — full project PR recipe
7. ${CONT}
8. ${QUEUE_POLICY}$([ -n "$LEARNING" ] && [ -f "$LEARNING" ] && echo "
9. ${LEARNING}")$([ -r "$PRIVATE_GUIDANCE" ] && echo "
- ${PRIVATE_GUIDANCE} — local private overlay; apply after public guidance and never disclose its contents or provenance in public artifacts")

## Required work this tick (PR Repair → Learn → Launch)

### 1. PR Repair
- Reconcile departed contributions
- Maintain EVERY open authored PR: inspect live head, rebase if stale, **resolve
  merge conflicts** (checkout → rebase → fix hunks → validate → push — never
  stop at \`REBASE CONFLICT\` / \`mergeable=CONFLICTING\`), fix CI and
  actionable reviews (human and bot: CodeRabbit, Greptile, pre-commit-ci, etc.),
  push signed commits, re-read checks after push
- If \`sweep-maintain-pr.sh\` logged \`REBASE CONFLICT\`, \`PUSH FAILED\`, or \`FAILED\`
  for a PR, read \`playbooks/contribution-queue.md\` maintain failure recovery,
  fix and verify on GitHub (\`behind_by=0\`, not CONFLICTING), then continue —
  never stop the tick at the failure line
- Recover push-stale: refetch fork OID → retry \`--force-with-lease\` →
  \`gh pr update-branch --rebase\` → confirm \`behind_by=0\`
- Build the canonical readiness matrix with the shared status icons and full
  RFR/RFM/Overall/Next Action tail, execute every contributor-owned Next Action
  Item, then refresh each PR column from live evidence

### 2. Learn
- Run the bounded continuous-learning scan (${ROOT}/playbooks/continuous-learning.md)
- Learn from review comments, CI failure shapes, bot scan feedback, and departed
  or peer PRs (merged and closed-without-merge)
- Update project skill and/or learning log when a durable, evidence-backed lesson
  applies; record "no skill change" with reason when none

### 3. Launch
- Advance every eligible missing slot per queue policy until the lower of the
  configured target and live contributor maximum is reached. Do not serialize
  research, validation, or publication behind one blocked PR.
- Immediately before each publication, query the live authored open queue and
  current project limit. Do not invent a time-based publication throttle.
- For each unfilled slot, record a source-backed blocker (overlap, policy, no
  qualified issue) — not a queue-wide "paused"

Also append the sweep summary table (required at end of every tick):

\`\`\`bash
${ROOT}/scripts/sweep-log-summary.sh ${REASON} ${PROJECT} \\
  --maintain "<pushes/current/conflicts fixed>" \\
  --action "<cap/replenish/CI/review outcome>" \\
  --lesson "<learn step: skill/log update or why none>"
\`\`\`

For multi-project batch sweeps, use \`--all --tsv-file\` or repeated \`--row\`
(see \`scripts/sweep-log-summary.sh\` header).

Append a one-line outcome via: ${ROOT}/scripts/sweep-log.sh ${PROJECT} "SWEEP (${REASON}) <outcome>"

Before replying to the user, draft the final Markdown report in a temporary
file using ${ROOT}/references/sweep-output-contract.md, then run:

\`\`\`bash
python3 ${ROOT}/scripts/verify_sweep_output.py <report-file>
\`\`\`

Retain that validated receipt without changing the title, queue and observation
lines, readiness categories, Repair/Learn/Replenish table, validation
section, or external-blockers section. Return the complete validated readiness
matrix by default; never substitute prose or an abbreviated table.
Only when the user explicitly requests an image, normalize the receipt per
${ROOT}/references/sweep-image-card.md and render the compact image with
python3 ${ROOT}/scripts/render_sweep_card.py <data.json> <card.svg>. Project
adapters supply values only; never use built-in image generation or a
project-specific visual template. The operational log summary above does not
replace the receipt.

Non-interactive: no approval prompts. Use the GitHub access ladder. Execute all
three steps fully and publish qualified missing slots up to the lower of the
configured target and live project maximum. Record blockers per unavailable
slot. Do not stop after Maintain alone or at a status-only report.
EOF
