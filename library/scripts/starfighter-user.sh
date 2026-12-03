# Sourced by the sweep scripts: the person running Starfighter. Starfighter sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${STARFIGHTER_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${STARFIGHTER_NAME:=$(git config --global user.name)}"
: "${STARFIGHTER_EMAIL:=$(git config --global user.email)}"
if [ -z "${STARFIGHTER_CHECKOUTS:-}" ]; then
  ws_home="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  for ws_state in "${STARFIGHTER_DATA_DIR:-/nonexistent}/state.json" "$ws_home/.starfighter/state.json"; do
    [ -f "$ws_state" ] || continue
    STARFIGHTER_CHECKOUTS="$(node -e 'try{process.stdout.write(String(require(process.argv[1]).profile?.checkouts||""))}catch{}' "$ws_state" 2>/dev/null)"
    [ -n "$STARFIGHTER_CHECKOUTS" ] && break
  done
fi
if [ -z "${STARFIGHTER_CHECKOUTS:-}" ]; then
  for root in "$HOME/code" "$HOME/src" "$HOME/projects" "$HOME/workspace" "$HOME/Developer" "$HOME/git"; do
    if [ -d "$root" ]; then STARFIGHTER_CHECKOUTS="$root"; break; fi
  done
  : "${STARFIGHTER_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$STARFIGHTER_GITHUB" ] || [ -z "$STARFIGHTER_NAME" ] || [ -z "$STARFIGHTER_EMAIL" ]; then
  echo "Set STARFIGHTER_GITHUB, STARFIGHTER_NAME and STARFIGHTER_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export STARFIGHTER_GITHUB STARFIGHTER_NAME STARFIGHTER_EMAIL STARFIGHTER_CHECKOUTS
