#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Legacy queue helper; policy handoffs require the agent's upstream stage owner.
set -euo pipefail
. "$(dirname "$0")/warpspeed-user.sh"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.warpspeed"
PROJECT="${1:?usage: sweep-maintain.sh <skillspector|nemoclaw|inspect-ai|hadoop|airflow|superset>}"
REASON="${2:-maintain}"
MAINTAIN="$ROOT/scripts/sweep-maintain-pr.sh"
LOG="$ROOT/scripts/sweep-log.sh"

if [[ "$PROJECT" == "nemoclaw" ]]; then
  echo "NemoClaw tracking is disabled by user request; no Launch or Repair performed." >&2
  exit 0
fi

case "$PROJECT" in
  skillspector)
    REPO="NVIDIA/SkillSpector"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/nvidia/skillspector"
    export PROJECT=skillspector
    if [[ -d "$CLONE/.git" ]]; then
      git -C "$CLONE" remote get-url fork &>/dev/null || \
        git -C "$CLONE" remote add fork git@github.com:$WARPSPEED_GITHUB/SkillSpector.git
      git -C "$CLONE" remote get-url upstream &>/dev/null || \
        git -C "$CLONE" remote rename origin upstream 2>/dev/null || \
        git -C "$CLONE" remote add upstream https://github.com/NVIDIA/SkillSpector.git
    fi
    FORK_REMOTE=fork
    UPSTREAM_REMOTE=upstream
    MAIN_BRANCH=main
    ;;
  nemoclaw)
    REPO="NVIDIA/NemoClaw"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/nvidia/nemoclaw"
    export PROJECT=nemoclaw
    FORK_REMOTE=fork
    UPSTREAM_REMOTE=origin
    MAIN_BRANCH=main
    ;;
  inspect-ai)
    REPO="UKGovernmentBEIS/inspect_ai"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/inspect-ai/inspect_ai"
    export PROJECT=inspect-ai
    if [[ -d "$CLONE/.git" ]]; then
      git -C "$CLONE" remote get-url fork &>/dev/null || \
        git -C "$CLONE" remote add fork git@github.com:$WARPSPEED_GITHUB/inspect_ai.git
      git -C "$CLONE" remote get-url upstream &>/dev/null || {
        if git -C "$CLONE" remote get-url origin | grep -q UKGovernmentBEIS; then
          git -C "$CLONE" remote rename origin upstream 2>/dev/null || true
        fi
        git -C "$CLONE" remote get-url upstream &>/dev/null || \
          git -C "$CLONE" remote add upstream https://github.com/UKGovernmentBEIS/inspect_ai.git
      }
    fi
    FORK_REMOTE=fork
    UPSTREAM_REMOTE=upstream
    MAIN_BRANCH=main
    ;;
  hadoop)
    REPO="apache/hadoop"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/apache/hadoop"
    export PROJECT=hadoop
    if [[ -d "$CLONE/.git" ]]; then
      git -C "$CLONE" remote get-url apache &>/dev/null || \
        git -C "$CLONE" remote add apache https://github.com/apache/hadoop.git
      git -C "$CLONE" remote get-url origin &>/dev/null || \
        git -C "$CLONE" remote add origin git@github.com:$WARPSPEED_GITHUB/hadoop.git
    fi
    FORK_REMOTE=origin
    UPSTREAM_REMOTE=apache
    MAIN_BRANCH=trunk
    ;;
  airflow)
    REPO="apache/airflow"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/apache/airflow"
    export PROJECT=airflow
    if [[ -d "$CLONE/.git" ]]; then
      git -C "$CLONE" remote get-url apache &>/dev/null || \
        git -C "$CLONE" remote add apache https://github.com/apache/airflow.git
      git -C "$CLONE" remote get-url origin &>/dev/null || \
        git -C "$CLONE" remote add origin git@github.com:$WARPSPEED_GITHUB/airflow.git
    fi
    FORK_REMOTE=origin
    UPSTREAM_REMOTE=apache
    MAIN_BRANCH=main
    ;;
  superset)
    REPO="apache/superset"
    CLONE="$WARPSPEED_CHECKOUTS/worktrees/apache/superset"
    export PROJECT=superset
    if [[ -d "$CLONE/.git" ]]; then
      git -C "$CLONE" remote get-url apache &>/dev/null || \
        git -C "$CLONE" remote add apache https://github.com/apache/superset.git
      git -C "$CLONE" remote get-url origin &>/dev/null || \
        git -C "$CLONE" remote add origin git@github.com:$WARPSPEED_GITHUB/superset.git
    fi
    FORK_REMOTE=origin
    UPSTREAM_REMOTE=apache
    MAIN_BRANCH=master
    ;;
  *)
    echo "unknown project: $PROJECT" >&2
    exit 1
    ;;
esac

if [[ -z "${WARPSPEED_RUN_ID:-}" && -f "$STATE/runtime-current/$PROJECT" ]]; then
  WARPSPEED_RUN_ID="$(tr -d '\r\n' <"$STATE/runtime-current/$PROJECT")"
  case "$WARPSPEED_RUN_ID" in
    ""|*[!A-Za-z0-9._-]*) unset WARPSPEED_RUN_ID ;;
    *) export WARPSPEED_RUN_ID ;;
  esac
fi

if [[ -n "${WARPSPEED_RUN_ID:-}" ]]; then
  WARPSPEED_RUNTIME_DIR="$STATE/runs/$WARPSPEED_RUN_ID/$PROJECT"
  export WARPSPEED_RUNTIME_DIR
  export WARPSPEED_SWEEP_OUTPUT="$WARPSPEED_RUNTIME_DIR/sweep.log"
  export TMPDIR="$WARPSPEED_RUNTIME_DIR/tmp"
else
  WARPSPEED_RUNTIME_DIR="${WARPSPEED_RUNTIME_DIR:-$STATE/tmp/$PROJECT}"
  export WARPSPEED_RUNTIME_DIR
fi
mkdir -p "$WARPSPEED_RUNTIME_DIR/tmp"

"$LOG" "$PROJECT" "MAINTAIN ($REASON) starting for $REPO"

if [[ ! -d "$CLONE/.git" ]]; then
  "$LOG" "$PROJECT" "MAINTAIN ERROR clone missing at $CLONE — run bootstrap first"
  exit 1
fi

JSON=$(gh pr list --repo "$REPO" --author "$WARPSPEED_GITHUB" --state open --limit 20 \
  --json number,headRefName 2>&1) || {
  "$LOG" "$PROJECT" "MAINTAIN ERROR gh pr list failed: $JSON"
  exit 1
}

COUNT=$(echo "$JSON" | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")
if [[ "$COUNT" -eq 0 ]]; then
  "$LOG" "$PROJECT" "MAINTAIN ($REASON) no open PRs"
  "$ROOT/scripts/sweep-notify.sh" "$PROJECT" 0 || true
  echo "MAINTAIN_PUSHED=0"
  exit 0
fi

TRACKER="$WARPSPEED_RUNTIME_DIR/tmp/maintain-tracker-$$"
: >"$TRACKER"
export SWEEP_MAINTAIN_TRACKER="$TRACKER"

echo "$JSON" | python3 -c "
import json, sys
for p in json.load(sys.stdin):
    print(p['number'], p['headRefName'])
" | while read -r pr branch; do
  if "$MAINTAIN" "$REPO" "$pr" "$branch" "$CLONE" "$FORK_REMOTE" "$UPSTREAM_REMOTE" "$MAIN_BRANCH"; then
    :
  else
    ec=$?
    if [[ "$ec" -eq 3 ]]; then
      "$LOG" "$PROJECT" "MAINTAIN #$pr POLICY_HANDOFF ($branch) — use upstream stage owner; repair not completed by helper"
      echo "handoff" >>"$TRACKER"
      continue
    elif [[ "$ec" -eq 2 ]]; then
      "$LOG" "$PROJECT" "MAINTAIN #$pr CONFLICT ($branch) — resolve rebase, validate, push"
    else
      "$LOG" "$PROJECT" "MAINTAIN #$pr FAILED ($branch)"
    fi
    echo "failed" >>"$TRACKER"
  fi
done

PUSHED=$(grep -c '^push$' "$TRACKER" 2>/dev/null) || PUSHED=0
CURRENT=$(grep -c '^current$' "$TRACKER" 2>/dev/null) || CURRENT=0
FAILED=$(grep -c '^failed$' "$TRACKER" 2>/dev/null) || FAILED=0
HANDOFF=$(grep -c '^handoff$' "$TRACKER" 2>/dev/null) || HANDOFF=0
if [[ "$PUSHED" -gt 0 ]]; then
  "$LOG" --push "$PROJECT" "MAINTAIN ($REASON) tick summary: ${PUSHED} push(es), ${CURRENT} already current, ${FAILED} failed"
else
  "$LOG" "$PROJECT" "MAINTAIN ($REASON) tick summary: 0 pushes, ${CURRENT} already current, ${FAILED} failed"
fi

echo "MAINTAIN_PUSHED=$PUSHED"
echo "MAINTAIN_POLICY_HANDOFF=$HANDOFF"

# Do not emit a post-maintenance health summary as if these PRs were repaired.
if [[ "$HANDOFF" -gt 0 ]]; then
  "$LOG" "$PROJECT" "MAINTAIN ($REASON) $HANDOFF PR(s) require upstream policy handling; continue with the stage owner"
  exit 3
fi

"$ROOT/scripts/sweep-notify.sh" "$PROJECT" "$PUSHED" || true
"$ROOT/scripts/sweep-status.sh" "$PROJECT" "post-$REASON"
