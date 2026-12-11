#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Live queue snapshot → sweep-output.log (verify scheduler + gh access).
set -euo pipefail
. "$(dirname "$0")/warpspeed-user.sh"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT="${1:?usage: sweep-status.sh <skillspector|nemoclaw|inspect-ai|hadoop|airflow|superset> [reason]}"
REASON="${2:-status-check}"
LOG="$ROOT/scripts/sweep-log.sh"

if [[ "$PROJECT" == "nemoclaw" ]]; then
  echo "NemoClaw tracking is disabled by user request; no Launch or Repair performed." >&2
  exit 0
fi

case "$PROJECT" in
  skillspector)
    REPO="NVIDIA/SkillSpector"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=5
    ;;
  nemoclaw)
    REPO="NVIDIA/NemoClaw"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=5
    ;;
  inspect-ai)
    REPO="UKGovernmentBEIS/inspect_ai"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=4
    ;;
  hadoop)
    REPO="apache/hadoop"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=5
    ;;
  airflow)
    REPO="apache/airflow"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=5
    ;;
  superset)
    REPO="apache/superset"
    AUTHOR="$WARPSPEED_GITHUB"
    TARGET=5
    ;;
  *)
    echo "unknown project: $PROJECT" >&2
    exit 1
    ;;
esac

if ! command -v gh >/dev/null 2>&1; then
  "$LOG" "$PROJECT" "ERROR ($REASON): gh not found"
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  "$LOG" "$PROJECT" "ERROR ($REASON): gh not authenticated"
  exit 1
fi

JSON=$(gh pr list --repo "$REPO" --author "$AUTHOR" --state open --limit 20 \
  --json number,title,isDraft,mergeable,mergeStateStatus,statusCheckRollup,reviewDecision,headRefOid 2>&1) || {
  "$LOG" "$PROJECT" "ERROR ($REASON): gh pr list failed: $JSON"
  exit 1
}

ADVISOR_FILE=""
if [[ "$PROJECT" == "nemoclaw" ]]; then
  ADVISOR_FILE=$(mktemp)
  trap 'rm -f "$ADVISOR_FILE"' EXIT
  while read -r pr head; do
    [[ -n "$pr" ]] || continue
    state=$("$ROOT/scripts/nemoclaw-advisor-status.sh" "$pr" "$head" | cut -f1)
    printf '%s\t%s\n' "$pr" "$state" >>"$ADVISOR_FILE"
  done < <(printf '%s' "$JSON" | python3 -c '
import json, sys
for pr in json.load(sys.stdin):
    print(pr["number"], pr["headRefOid"])
')
fi

OPEN=$(echo "$JSON" | python3 -c "
import json, sys
prs = json.load(sys.stdin)
advisor = {}
if sys.argv[1]:
    with open(sys.argv[1], encoding='utf-8') as stream:
        advisor = dict(line.rstrip('\\n').split('\\t', 1) for line in stream if line.strip())
healthy = 0
lines = []
for p in prs:
    n = p['number']
    ms = p.get('mergeStateStatus') or 'UNKNOWN'
    mb = p.get('mergeable') or 'UNKNOWN'
    rd = p.get('reviewDecision') or 'NONE'
    checks = p.get('statusCheckRollup') or []
    fail = sum(1 for c in checks if (c.get('conclusion') or c.get('state')) in ('FAILURE','FAILED','ERROR'))
    pend = sum(1 for c in checks if (c.get('conclusion') or c.get('state')) in ('PENDING','IN_PROGRESS','QUEUED', None) and c.get('conclusion') not in ('SUCCESS','SKIPPED','NEUTRAL'))
    conflict = mb == 'CONFLICTING' or ms == 'DIRTY'
    behind = ms == 'BEHIND'
    advisor_state = advisor.get(str(n), 'not-applicable')
    advisor_ok = advisor_state in ('not-applicable', 'current-success')
    ok = fail == 0 and not conflict and not behind and rd != 'CHANGES_REQUESTED' and advisor_ok
    if ok: healthy += 1
    lines.append(f\"#{n} merge={ms} mergeable={mb} review={rd} ci_fail={fail} ci_pending={pend} advisor={advisor_state}\")
print(len(prs), healthy)
print('; '.join(lines))
" "$ADVISOR_FILE" 2>&1) || {
  "$LOG" "$PROJECT" "ERROR ($REASON): parse failed"
  exit 1
}

COUNT=$(echo "$OPEN" | head -1 | awk '{print $1}')
HEALTHY=$(echo "$OPEN" | head -1 | awk '{print $2}')
DETAIL=$(echo "$OPEN" | tail -1)

"$LOG" "$PROJECT" "OK ($REASON) repo=$REPO open=$COUNT/$TARGET healthy=$HEALTHY/$TARGET | $DETAIL"
