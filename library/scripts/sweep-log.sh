#!/usr/bin/env bash
# Append a line to the Starfighter sweep output log (human-readable verification).
# Usage: sweep-log.sh <project> <message>
#        sweep-log.sh --push <project> <message>   # marks a git push (high visibility)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.starfighter"
PREFIX=""
if [[ "${1:-}" == "--push" ]]; then
  PREFIX="*** GIT PUSH *** "
  shift
fi
PROJECT="${1:?usage: sweep-log.sh [--push] <project> <message>}"
shift
if [[ -n "${STARFIGHTER_SWEEP_OUTPUT:-}" ]]; then
  OUT="$STARFIGHTER_SWEEP_OUTPUT"
elif [[ -n "${STARFIGHTER_RUN_ID:-}" ]]; then
  OUT="$STATE/runs/$STARFIGHTER_RUN_ID/$PROJECT/sweep.log"
elif [[ -f "$STATE/runtime-current/$PROJECT" ]]; then
  CURRENT_RUN="$(tr -d '\r\n' <"$STATE/runtime-current/$PROJECT")"
  case "$CURRENT_RUN" in
    ""|*[!A-Za-z0-9._-]*) OUT="$STATE/sweep-output.log" ;;
    *) OUT="$STATE/runs/$CURRENT_RUN/$PROJECT/sweep.log" ;;
  esac
else
  OUT="$STATE/sweep-output.log"
fi
mkdir -p "$(dirname "$OUT")"
TS="$("$ROOT/scripts/sweep-timestamp.sh")"
printf '%s [%s] %s%s\n' "$TS" "$PROJECT" "$PREFIX" "$*" >>"$OUT"
