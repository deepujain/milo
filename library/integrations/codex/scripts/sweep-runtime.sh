#!/usr/bin/env bash
# Codex adapter for the shared Kokoro sweep runtime.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec "$ROOT/scripts/sweep-runtime.sh" "$@"
