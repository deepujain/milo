#!/usr/bin/env bash
# Compatibility helper for an explicitly requested maintenance-only pass.
# Full sweeps require one parallel local subagent per project.
# Usage: sweep-all-projects.sh --maintenance-only [reason]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.warpspeed"; [[ -d "$STATE" || ! -d "$ROOT/.kokoro" ]] || STATE="$ROOT/.kokoro"
if [[ "${1:-}" != "--maintenance-only" ]]; then
  echo "sweep-all-projects.sh is maintenance-only and is not a full sweep." >&2
  echo "For 'Warp Speed train all', launch one parallel local subagent per project." >&2
  echo "Each subagent must complete Maintain, Learn, and Replenish." >&2
  exit 2
fi
shift

REASON="${1:-manual-maintenance-all}"
PROJECTS=(skillspector inspect-ai hadoop airflow superset)

rm -rf "$STATE/maintain-locks"/* 2>/dev/null || true
mkdir -p "$STATE/maintain-locks"

for p in "${PROJECTS[@]}"; do
  echo "========== $p =========="
  "$ROOT/scripts/sweep-maintain.sh" "$p" "$REASON" || true
done
