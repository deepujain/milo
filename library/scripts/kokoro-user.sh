# Sourced by the sweep scripts: the person running Kokoro. Kokoro sets these for its agent runs from the setup
# profile; run by hand, they fall back to the GitHub CLI login, the global git identity and the home folder.
: "${KOKORO_GITHUB:=$(gh api user -q .login 2>/dev/null)}"
: "${KOKORO_NAME:=$(git config --global user.name)}"
: "${KOKORO_EMAIL:=$(git config --global user.email)}"
if [ -z "${KOKORO_CHECKOUTS:-}" ]; then
  for root in "$HOME/nvidia/oss" "$HOME/workspace" "$HOME/Documents/ChatGPT" "$HOME/code"; do
    if [ -d "$root" ]; then KOKORO_CHECKOUTS="$root"; break; fi
  done
  : "${KOKORO_CHECKOUTS:=$HOME/code}"
fi
if [ -z "$KOKORO_GITHUB" ] || [ -z "$KOKORO_NAME" ] || [ -z "$KOKORO_EMAIL" ]; then
  echo "Set KOKORO_GITHUB, KOKORO_NAME and KOKORO_EMAIL, or sign in with gh and set git user.name and user.email." >&2
  exit 1
fi
export KOKORO_GITHUB KOKORO_NAME KOKORO_EMAIL KOKORO_CHECKOUTS
