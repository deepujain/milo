# Sourced by the sweep scripts: the person running Pulsar. Pulsar sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${PULSAR_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${PULSAR_NAME:=$(git config --global user.name)}"
: "${PULSAR_EMAIL:=$(git config --global user.email)}"
if [ -z "${PULSAR_CHECKOUTS:-}" ]; then
  for root in "$HOME/nvidia/oss" "$HOME/workspace" "$HOME/Documents/ChatGPT" "$HOME/code"; do
    if [ -d "$root" ]; then PULSAR_CHECKOUTS="$root"; break; fi
  done
  : "${PULSAR_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$PULSAR_GITHUB" ] || [ -z "$PULSAR_NAME" ] || [ -z "$PULSAR_EMAIL" ]; then
  echo "Set PULSAR_GITHUB, PULSAR_NAME and PULSAR_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export PULSAR_GITHUB PULSAR_NAME PULSAR_EMAIL PULSAR_CHECKOUTS
