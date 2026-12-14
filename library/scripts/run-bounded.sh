#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Run one local validation command at low priority under a hard wall-clock limit.
# Usage: run-bounded.sh <minutes 1-120 | seconds with an s suffix, e.g. 90s> <command> [args...]
# External projects (outside NVIDIA and NemoClaw) use at most 30 minutes. On timeout the whole process group is
# killed and the script exits 124. Do not retry a command that timed out; report it instead.
set -uo pipefail

if ! { (($# >= 2)) && [[ "$1" =~ ^[1-9][0-9]*s?$ ]]; }; then
  sed -n '3p' "$0" | sed 's/^# //' >&2
  exit 2
fi
if [[ "$1" == *s ]]; then limit=${1%s}; else limit=$(($1 * 60)); fi
((limit <= 7200)) || { sed -n '3p' "$0" | sed 's/^# //' >&2; exit 2; }
# Managed agents also use this entry point for project-local executables
# such as ./gradlew. Queue before starting the command's wall-clock budget.
if [[ -n "${WARPSPEED_HEAVY_RUNNER:-}" && -z "${WARPSPEED_HEAVY_HELD:-}" ]]; then
  exec "$WARPSPEED_HEAVY_RUNNER" "$@"
fi
label=$1
shift

set -m
nice -n 19 "$@" </dev/null &
pid=$!
stop() {
  kill -TERM -- "-$pid" 2>/dev/null
  for _ in 1 2 3 4 5; do kill -0 -- "-$pid" 2>/dev/null || return 0; sleep 1; done
  kill -KILL -- "-$pid" 2>/dev/null
}
trap 'stop; exit 130' INT TERM

start=$SECONDS
while kill -0 "$pid" 2>/dev/null; do
  if ((SECONDS - start >= limit)); then
    stop
    wait "$pid" 2>/dev/null
    printf 'run-bounded: stopped after %s: %s\n' "$([[ $label == *s ]] && echo "${limit} seconds" || echo "$((limit / 60)) minutes")" "$*" >&2
    exit 124
  fi
  sleep 1
done
wait "$pid"
