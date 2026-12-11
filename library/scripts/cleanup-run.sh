#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Remove only what one Warp Speed run created, then trim Colima's disk.
# Usage: cleanup-run.sh [--dry-run] [--path <dir-or-file>]... [--clone <dir>]...
#                       [--container <id>]... [--image <id-or-ref>]... [--volume <name>]...
# --path takes temporary files, directories and linked git worktrees, and refuses
# anything that holds a checkout. --clone takes a separate full clone this run
# made (for example a -base copy), never the project's main checkout. Every path
# must be absolute, not a symlink, and at least four levels deep. An image that
# a container still uses is skipped. Never prunes globally. Docker steps run
# only when a Docker target is given.
set -uo pipefail

usage() {
  sed -n '3,4p' "$0" | sed 's/^# //' >&2
  exit 2
}

dry=0
paths=() clones=() containers=() images=() volumes=()
while (($#)); do
  [[ "$1" == --dry-run ]] && { dry=1; shift; continue; }
  [[ -n "${2:-}" ]] || usage
  case "$1" in
    --path) paths+=("$2") ;;
    --clone) clones+=("$2") ;;
    --container) containers+=("$2") ;;
    --image) images+=("$2") ;;
    --volume) volumes+=("$2") ;;
    *) usage ;;
  esac
  shift 2
done
((${#paths[@]} + ${#clones[@]} + ${#containers[@]} + ${#images[@]} + ${#volumes[@]})) || usage

failed=0
run() {
  if ((dry)); then
    printf 'would run: %s\n' "$*"
  elif ! "$@"; then
    printf 'failed: %s\n' "$*" >&2
    failed=1
  fi
}
skip() {
  printf 'skipped %s\n' "$*" >&2
  failed=1
}
# Prints the normalized path when it is safe to consider. Returns 1 when it is
# already gone and 2 when it is refused.
checked() {
  local p="${1%/}" depth
  [[ "$p" == /* ]] || { printf 'skipped %s: not an absolute path\n' "$p" >&2; return 2; }
  [[ -e "$p" || -L "$p" ]] || { printf 'already gone: %s\n' "$p" >&2; return 1; }
  [[ ! -L "$p" ]] || { printf 'skipped %s: symlink\n' "$p" >&2; return 2; }
  depth="${p//[^\/]/}"
  ((${#depth} >= 4)) || { printf 'skipped %s: too close to the filesystem root\n' "$p" >&2; return 2; }
  printf '%s' "$p"
}

for p in ${paths[@]+"${paths[@]}"}; do
  p="$(checked "$p")"
  case $? in 0) ;; 1) continue ;; *) failed=1; continue ;; esac
  if [[ -d "$p" && -n "$(find "$p" -maxdepth 3 -name .git -type d -print -quit 2>/dev/null)" ]]; then
    skip "$p: holds a full checkout; pass a clone this run made with --clone"
    continue
  fi
  if [[ -f "$p/.git" ]]; then
    common="$(git -C "$p" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
    if [[ -n "$common" ]]; then
      run git -C "${common%/.git}" worktree remove --force "$p"
      run git -C "${common%/.git}" worktree prune
      continue
    fi
  fi
  run rm -rf -- "$p"
done

for p in ${clones[@]+"${clones[@]}"}; do
  p="$(checked "$p")"
  case $? in 0) ;; 1) continue ;; *) failed=1; continue ;; esac
  [[ -d "$p/.git" ]] || { skip "$p: not a full clone"; continue; }
  if [[ -n "$(git -C "$p" worktree list --porcelain | awk 'NR > 1 && /^worktree /')" ]]; then
    skip "$p: other worktrees still use this clone"
    continue
  fi
  run rm -rf -- "$p"
done

if ((${#containers[@]} + ${#images[@]} + ${#volumes[@]})); then
  if ! docker info >/dev/null 2>&1; then
    skip "Docker targets: Docker is not reachable"
  else
    for c in ${containers[@]+"${containers[@]}"}; do run docker rm -f -v "$c"; done
    for i in ${images[@]+"${images[@]}"}; do
      if [[ -n "$(docker ps -aq --filter "ancestor=$i" 2>/dev/null)" ]]; then
        skip "image $i: a container still uses it"
        continue
      fi
      run docker image rm "$i"
    done
    for v in ${volumes[@]+"${volumes[@]}"}; do run docker volume rm "$v"; done
    run docker builder prune -f
    if command -v colima >/dev/null 2>&1 && colima status >/dev/null 2>&1; then
      run colima ssh -- sudo fstrim -a
    fi
  fi
fi

printf 'internal drive free: %s GB\n' "$(df -g / | awk 'NR==2 {print $4}')"
exit "$failed"
