# Sourced by the sweep scripts: the person running Warp Speed. Warp Speed sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${WARPSPEED_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${WARPSPEED_NAME:=$(git config --global user.name)}"
: "${WARPSPEED_EMAIL:=$(git config --global user.email)}"
if [ -z "${WARPSPEED_CHECKOUTS:-}" ]; then
  for root in "$HOME/nvidia/oss" "$HOME/workspace" "$HOME/Documents/ChatGPT" "$HOME/code"; do
    if [ -d "$root" ]; then WARPSPEED_CHECKOUTS="$root"; break; fi
  done
  : "${WARPSPEED_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$WARPSPEED_GITHUB" ] || [ -z "$WARPSPEED_NAME" ] || [ -z "$WARPSPEED_EMAIL" ]; then
  echo "Set WARPSPEED_GITHUB, WARPSPEED_NAME and WARPSPEED_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export WARPSPEED_GITHUB WARPSPEED_NAME WARPSPEED_EMAIL WARPSPEED_CHECKOUTS
