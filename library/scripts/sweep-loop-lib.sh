#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Shared sweep tick helpers for continuation loops.
# shellcheck disable=SC2034  # ROOT, SCHED_LOG used by callers
set -euo pipefail

: "${ROOT:?ROOT must be set before sourcing sweep-loop-lib.sh}"
if [[ -z "${STATE:-}" ]]; then
  STATE="$ROOT/.warpspeed"
fi

INTERVAL="${INTERVAL:-1800}"
SCHED_LOG="${WARPSPEED_SWEEP_LOG:-$STATE/sweep-scheduler.log}"
PENDING="${WARPSPEED_PENDING_TICKS:-$STATE/pending-ticks.jsonl}"
PID_FILE="${WARPSPEED_LOOP_PID:-$STATE/sweep-loop.pid}"
PROMPT_SCRIPT="$ROOT/scripts/sweep-tick-prompt.sh"

mkdir -p "$(dirname "$SCHED_LOG")" "$(dirname "$PENDING")"

sched_log() {
  local line ts
  ts="$("$ROOT/scripts/sweep-timestamp.sh")"
  line="$(printf '%s [%s] %s' "$ts" "$PROJECT" "$*")"
  python3 - "$SCHED_LOG" "$line" <<'PY'
import fcntl, sys
path, line = sys.argv[1], sys.argv[2]
with open(path, "a") as f:
    fcntl.flock(f.fileno(), fcntl.LOCK_EX)
    f.write(line + "\n")
PY
}

fire_tick() {
  local REASON="${1:-scheduled}"
  : "${PROJECT:?PROJECT must be set before fire_tick}"
  SENTINEL="AGENT_LOOP_TICK_${PROJECT}-sweep"
  local TICK_AT PROMPT PAYLOAD LINE
  TICK_AT="$("$ROOT/scripts/sweep-timestamp.sh")"
  sched_log "TICK ($REASON) firing at $TICK_AT"
  PROMPT="$("$PROMPT_SCRIPT" "$PROJECT" "$REASON")"
  PAYLOAD=$(python3 -c '
import json, sys
print(json.dumps({
    "prompt": sys.stdin.read(),
    "tick_at": sys.argv[1],
    "project": sys.argv[2],
    "reason": sys.argv[3],
}))
' "$TICK_AT" "$PROJECT" "$REASON" <<<"$PROMPT")
  LINE="$SENTINEL $PAYLOAD"
  sched_log "TICK $LINE"
  python3 - "$PENDING" "$LINE" <<'PY'
import fcntl, sys
path, line = sys.argv[1], sys.argv[2]
with open(path, "a") as f:
    fcntl.flock(f.fileno(), fcntl.LOCK_EX)
    f.write(line + "\n")
PY
  # stdout for monitored-shell wake; never redirect loop stdout to a file
  echo "$LINE"
}

write_loop_pid() {
  printf '%s\n' "$$" >"$PID_FILE"
}

stop_sweep_loops() {
  pkill -f 'sweep-continuation-loop' 2>/dev/null || true
  rm -f "$STATE/sweep-loop.pid" 2>/dev/null || true
}
