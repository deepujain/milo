#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Append a sweep summary table to sweep-output.log.
#
# Single project (agent tick):
#   sweep-log-summary.sh <reason> <project> \
#     --maintain "all current, 0 push" \
#     --action "cap full" \
#     --lesson "no skill change"
#
# All queue projects (batch / end of manual-sweep-all):
#   sweep-log-summary.sh <reason> --all --tsv-file rows.tsv
#   # TSV columns: project,maintain,action,self-learning  (open/healthy from live gh)
#
#   sweep-log-summary.sh <reason> --all \
#     --row "project|maintain|action|lesson" \
#     --row "inspect-ai|..."
#
# Main-agent integration after project agents verified hidden/external gates:
#   --verified-row "project|open|target|healthy|maintain|action|lesson"
set -euo pipefail
. "$(dirname "$0")/warpspeed-user.sh"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.warpspeed"
OUT="${WARPSPEED_SUMMARY_OUTPUT:-$STATE/sweep-output.log}"
TS="$("$ROOT/scripts/sweep-timestamp.sh")"
AUTHOR="$WARPSPEED_GITHUB"
ALL_PROJECTS=(skillspector inspect-ai hadoop airflow superset ts-mono leaflet)

usage() {
  echo "usage: sweep-log-summary.sh <reason> <project> --maintain M --action A --lesson L" >&2
  echo "       sweep-log-summary.sh <reason> --all [--tsv-file F | --row ... | --verified-row ...]" >&2
  exit 1
}

project_repo() {
  case "$1" in
    pytorch) echo pytorch/pytorch ;;
    nat) echo NVIDIA/NeMo-Agent-Toolkit ;;
    skillevaluator) echo NVIDIA/SkillEvaluator ;;
    skillspector) echo NVIDIA/SkillSpector ;;
    nemoclaw) echo NVIDIA/NemoClaw ;;
    inspect-ai) echo UKGovernmentBEIS/inspect_ai ;;
    hadoop) echo apache/hadoop ;;
    airflow) echo apache/airflow ;;
    superset) echo apache/superset ;;
    ts-mono) echo meridianlabs-ai/ts-mono ;;
    leaflet) echo Leaflet/Leaflet ;;
    switchyard) echo NVIDIA-NeMo/Switchyard ;;
    *) return 1 ;;
  esac
}

project_target() {
  case "$1" in
    pytorch) echo 20 ;;
    inspect-ai) echo 4 ;;
    *) echo 5 ;;
  esac
}

gh_stats() {
  local project="$1"
  local repo
  repo=$(project_repo "$project") || return 1
  local json
  json=$(gh pr list --repo "$repo" --author "$AUTHOR" --state open --limit 20 \
    --json number,headRefOid,mergeable,mergeStateStatus,statusCheckRollup,reviewDecision 2>&1) || {
    echo "0 0"
    return 0
  }
  local advisor_file=""
  if [[ "$project" == "nemoclaw" ]]; then
    advisor_file=$(mktemp)
    while read -r pr head; do
      [[ -n "$pr" ]] || continue
      state=$("$ROOT/scripts/nemoclaw-advisor-status.sh" "$pr" "$head" | cut -f1)
      printf '%s\t%s\n' "$pr" "$state" >>"$advisor_file"
    done < <(printf '%s' "$json" | python3 -c '
import json, sys
for pr in json.load(sys.stdin):
    print(pr["number"], pr["headRefOid"])
')
  fi
  echo "$json" | python3 -c "
import json, sys
prs = json.load(sys.stdin)
advisor = {}
if sys.argv[1]:
    with open(sys.argv[1], encoding='utf-8') as stream:
        advisor = dict(line.rstrip('\\n').split('\\t', 1) for line in stream if line.strip())
healthy = 0
for p in prs:
    ms = p.get('mergeStateStatus') or 'UNKNOWN'
    mb = p.get('mergeable') or 'UNKNOWN'
    rd = p.get('reviewDecision') or 'NONE'
    checks = p.get('statusCheckRollup') or []
    fail = sum(1 for c in checks if (c.get('conclusion') or c.get('state')) in ('FAILURE','FAILED','ERROR'))
    conflict = mb == 'CONFLICTING' or ms == 'DIRTY'
    behind = ms == 'BEHIND'
    advisor_state = advisor.get(str(p['number']), 'not-applicable')
    advisor_ok = advisor_state in ('not-applicable', 'current-success')
    if fail == 0 and not conflict and not behind and rd != 'CHANGES_REQUESTED' and advisor_ok:
        healthy += 1
print(len(prs), healthy)
" "$advisor_file"
  [[ -z "$advisor_file" ]] || rm -f "$advisor_file"
}

last_maintain_summary() {
  local project="$1"
  local reason="$2"
  grep "\[$project\].*MAINTAIN ($reason) tick summary:" "$OUT" 2>/dev/null | tail -1 \
    | sed -E 's/^[^]]+] //; s/^MAINTAIN \([^)]+\) tick summary: //' \
    || echo "—"
}

validate_summary_text() {
  local field="$1" value="$2"
  local normalized
  normalized=$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')
  case "$normalized" in
    *"see tick"*|*"see sweep"*|*"see queue-policy"*|*"see log"*)
      echo "sweep-log-summary: $field must summarize the result, not point elsewhere: $value" >&2
      exit 1
      ;;
  esac
}

render_summary_block() {
  local scope="$1" reason="$2"
  shift 2
  local rows_json="["
  local first=1
  while [[ $# -gt 0 ]]; do
    IFS='|' read -r proj open tgt healthy maintain action lesson <<<"$1"
    [[ $first -eq 1 ]] || rows_json+=","
    first=0
    rows_json+=$(python3 -c '
import json, sys
proj, open_, tgt, healthy, maintain, action, lesson = sys.argv[1:8]
print(json.dumps([
    proj,
    f"{open_}/{tgt}",
    f"{healthy}/{tgt}",
    maintain,
    action,
    lesson,
]))
' "$proj" "$open" "$tgt" "$healthy" "$maintain" "$action" "$lesson")
    shift
  done
  rows_json+="]"

  {
    printf '%s [%s] SWEEP SUMMARY (%s)\n' "$TS" "$scope" "$reason"
    printf '%s\n' "$(python3 "$ROOT/scripts/format-sweep-summary-table.py" <<EOF
{"headers":["Project","Open","Healthy","Maintain","Action","Self Learning"],"rows":$rows_json}
EOF
)"
  } >>"$OUT"
}

append_table() {
  render_summary_block "all" "$@"
}

append_single_row_table() {
  local reason="$1" project="$2" open="$3" tgt="$4" healthy="$5"
  local maintain="$6" action="$7" lesson="$8"
  render_summary_block "$project" "$reason" \
    "$project|$open|$tgt|$healthy|$maintain|$action|$lesson"
}

[[ $# -ge 1 ]] || usage
REASON="$1"
shift

if [[ "${1:-}" == "--all" ]]; then
  shift
  TSV_FILE=""
  ROWS=()
  VERIFIED_ROWS=()
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --tsv-file)
        TSV_FILE="$2"
        shift 2
        ;;
      --row)
        ROWS+=("$2")
        shift 2
        ;;
      --verified-row)
        VERIFIED_ROWS+=("$2")
        shift 2
        ;;
      *)
        echo "unknown arg: $1" >&2
        usage
        ;;
    esac
  done

  if [[ -n "$TSV_FILE" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ -z "$line" || "$line" =~ ^# ]] && continue
      ROWS+=("$line")
    done <"$TSV_FILE"
  fi

  if [[ ${#ROWS[@]} -eq 0 && ${#VERIFIED_ROWS[@]} -eq 0 ]]; then
    echo "sweep-log-summary: --all requires --tsv-file, --row, or --verified-row" >&2
    exit 1
  fi

  TABLE_ROWS=()
  if [[ ${#ROWS[@]} -gt 0 ]]; then
    for entry in "${ROWS[@]}"; do
      IFS='|' read -r project maintain action lesson <<<"$entry"
      project_repo "$project" >/dev/null || { echo "unknown project: $project" >&2; exit 1; }
      read -r open healthy <<<"$(gh_stats "$project")"
      tgt=$(project_target "$project")
      if [[ "$maintain" == "auto" || -z "$maintain" ]]; then
        maintain="$(last_maintain_summary "$project" "$REASON")"
      fi
      validate_summary_text "Maintain" "$maintain"
      validate_summary_text "Action" "$action"
      validate_summary_text "Self Learning" "$lesson"
      TABLE_ROWS+=("$project|$open|$tgt|$healthy|$maintain|$action|$lesson")
    done
  fi
  if [[ ${#VERIFIED_ROWS[@]} -gt 0 ]]; then
    for entry in "${VERIFIED_ROWS[@]}"; do
      IFS='|' read -r project open tgt healthy maintain action lesson <<<"$entry"
      project_repo "$project" >/dev/null || { echo "unknown project: $project" >&2; exit 1; }
      [[ "$open" =~ ^[0-9]+$ && "$tgt" =~ ^[0-9]+$ && "$healthy" =~ ^[0-9]+$ ]] || {
        echo "sweep-log-summary: verified counts must be non-negative integers: $entry" >&2
        exit 1
      }
      validate_summary_text "Maintain" "$maintain"
      validate_summary_text "Action" "$action"
      validate_summary_text "Self Learning" "$lesson"
      TABLE_ROWS+=("$project|$open|$tgt|$healthy|$maintain|$action|$lesson")
    done
  fi

  append_table "$REASON" "${TABLE_ROWS[@]}"
  exit 0
fi

PROJECT="${1:?project required for single-project summary}"
shift
project_repo "$PROJECT" >/dev/null || { echo "unknown project: $PROJECT" >&2; exit 1; }

MAINTAIN="" ACTION="" LESSON=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --maintain) MAINTAIN="$2"; shift 2 ;;
    --action) ACTION="$2"; shift 2 ;;
    --lesson) LESSON="$2"; shift 2 ;;
    *) usage ;;
  esac
done

[[ -n "$MAINTAIN" && -n "$ACTION" && -n "$LESSON" ]] || usage
validate_summary_text "Maintain" "$MAINTAIN"
validate_summary_text "Action" "$ACTION"
validate_summary_text "Self Learning" "$LESSON"

read -r open healthy <<<"$(gh_stats "$PROJECT")"
tgt=$(project_target "$PROJECT")
append_single_row_table "$REASON" "$PROJECT" "$open" "$tgt" "$healthy" "$MAINTAIN" "$ACTION" "$LESSON"
