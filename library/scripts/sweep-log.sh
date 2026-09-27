#!/usr/bin/env bash
# Append a line to the Pulsar sweep output log (human-readable verification).
# Usage: sweep-log.sh <project> <message>
#        sweep-log.sh --push <project> <message>   # marks a git push (high visibility)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PREFIX=""
if [[ "${1:-}" == "--push" ]]; then
  PREFIX="*** GIT PUSH *** "
  shift
fi
PROJECT="${1:?usage: sweep-log.sh [--push] <project> <message>}"
shift
if [[ -n "${PULSAR_SWEEP_OUTPUT:-}" ]]; then
  OUT="$PULSAR_SWEEP_OUTPUT"
elif [[ -n "${PULSAR_RUN_ID:-}" ]]; then
  OUT="$ROOT/.pulsar/runs/$PULSAR_RUN_ID/$PROJECT/sweep.log"
elif [[ -f "$ROOT/.pulsar/runtime-current/$PROJECT" ]]; then
  CURRENT_RUN="$(tr -d '\r\n' <"$ROOT/.pulsar/runtime-current/$PROJECT")"
  case "$CURRENT_RUN" in
    ""|*[!A-Za-z0-9._-]*) OUT="$ROOT/.pulsar/sweep-output.log" ;;
    *) OUT="$ROOT/.pulsar/runs/$CURRENT_RUN/$PROJECT/sweep.log" ;;
  esac
else
  OUT="$ROOT/.pulsar/sweep-output.log"
fi
mkdir -p "$(dirname "$OUT")"
TS="$("$ROOT/scripts/sweep-timestamp.sh")"
printf '%s [%s] %s%s\n' "$TS" "$PROJECT" "$PREFIX" "$*" >>"$OUT"
