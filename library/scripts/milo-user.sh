# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Sourced by the sweep scripts: the person running Milo. Milo sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${MILO_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${MILO_NAME:=$(git config --global user.name)}"
: "${MILO_EMAIL:=$(git config --global user.email)}"
if [ -z "${MILO_CHECKOUTS:-}" ]; then
  ws_home="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  for ws_state in "${MILO_DATA_DIR:-/nonexistent}/state.json" "$ws_home/.milo/state.json"; do
    [ -f "$ws_state" ] || continue
    MILO_CHECKOUTS="$(node -e 'try{process.stdout.write(String(require(process.argv[1]).profile?.checkouts||""))}catch{}' "$ws_state" 2>/dev/null)"
    [ -n "$MILO_CHECKOUTS" ] && break
  done
fi
if [ -z "${MILO_CHECKOUTS:-}" ]; then
  for root in "$HOME/code" "$HOME/src" "$HOME/projects" "$HOME/workspace" "$HOME/Developer" "$HOME/git"; do
    if [ -d "$root" ]; then MILO_CHECKOUTS="$root"; break; fi
  done
  : "${MILO_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$MILO_GITHUB" ] || [ -z "$MILO_NAME" ] || [ -z "$MILO_EMAIL" ]; then
  echo "Set MILO_GITHUB, MILO_NAME and MILO_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export MILO_GITHUB MILO_NAME MILO_EMAIL MILO_CHECKOUTS
