#!/usr/bin/env bash
# Append a line to the kokoro sweep output log (human-readable verification).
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
if [[ -n "${KOKORO_SWEEP_OUTPUT:-}" ]]; then
  OUT="$KOKORO_SWEEP_OUTPUT"
elif [[ -n "${KOKORO_RUN_ID:-}" ]]; then
  OUT="$ROOT/.kokoro/runs/$KOKORO_RUN_ID/$PROJECT/sweep.log"
elif [[ -f "$ROOT/.kokoro/runtime-current/$PROJECT" ]]; then
  CURRENT_RUN="$(tr -d '\r\n' <"$ROOT/.kokoro/runtime-current/$PROJECT")"
  case "$CURRENT_RUN" in
    ""|*[!A-Za-z0-9._-]*) OUT="$ROOT/.kokoro/sweep-output.log" ;;
    *) OUT="$ROOT/.kokoro/runs/$CURRENT_RUN/$PROJECT/sweep.log" ;;
  esac
else
  OUT="$ROOT/.kokoro/sweep-output.log"
fi
mkdir -p "$(dirname "$OUT")"
TS="$("$ROOT/scripts/sweep-timestamp.sh")"
printf '%s [%s] %s%s\n' "$TS" "$PROJECT" "$PREFIX" "$*" >>"$OUT"
