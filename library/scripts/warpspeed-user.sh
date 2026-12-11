# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Sourced by the sweep scripts: the person running Warp Speed. Warp Speed sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${WARPSPEED_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${WARPSPEED_NAME:=$(git config --global user.name)}"
: "${WARPSPEED_EMAIL:=$(git config --global user.email)}"
if [ -z "${WARPSPEED_CHECKOUTS:-}" ]; then
  ws_home="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  for ws_state in "${WARPSPEED_DATA_DIR:-/nonexistent}/state.json" "$ws_home/.warpspeed/state.json"; do
    [ -f "$ws_state" ] || continue
    WARPSPEED_CHECKOUTS="$(node -e 'try{process.stdout.write(String(require(process.argv[1]).profile?.checkouts||""))}catch{}' "$ws_state" 2>/dev/null)"
    [ -n "$WARPSPEED_CHECKOUTS" ] && break
  done
fi
if [ -z "${WARPSPEED_CHECKOUTS:-}" ]; then
  for root in "$HOME/code" "$HOME/src" "$HOME/projects" "$HOME/workspace" "$HOME/Developer" "$HOME/git"; do
    if [ -d "$root" ]; then WARPSPEED_CHECKOUTS="$root"; break; fi
  done
  : "${WARPSPEED_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$WARPSPEED_GITHUB" ] || [ -z "$WARPSPEED_NAME" ] || [ -z "$WARPSPEED_EMAIL" ]; then
  echo "Set WARPSPEED_GITHUB, WARPSPEED_NAME and WARPSPEED_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export WARPSPEED_GITHUB WARPSPEED_NAME WARPSPEED_EMAIL WARPSPEED_CHECKOUTS
