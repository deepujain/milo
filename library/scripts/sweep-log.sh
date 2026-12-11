#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Append a line to the Warp Speed sweep output log (human-readable verification).
# Usage: sweep-log.sh <project> <message>
#        sweep-log.sh --push <project> <message>   # marks a git push (high visibility)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.warpspeed"
PREFIX=""
if [[ "${1:-}" == "--push" ]]; then
  PREFIX="*** GIT PUSH *** "
  shift
fi
PROJECT="${1:?usage: sweep-log.sh [--push] <project> <message>}"
shift
if [[ -n "${WARPSPEED_SWEEP_OUTPUT:-}" ]]; then
  OUT="$WARPSPEED_SWEEP_OUTPUT"
elif [[ -n "${WARPSPEED_RUN_ID:-}" ]]; then
  OUT="$STATE/runs/$WARPSPEED_RUN_ID/$PROJECT/sweep.log"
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
