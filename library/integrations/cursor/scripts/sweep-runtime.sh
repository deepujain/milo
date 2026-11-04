#!/usr/bin/env bash
# Cursor adapter for the shared Warp Speed sweep runtime.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec "$ROOT/scripts/sweep-runtime.sh" "$@"
