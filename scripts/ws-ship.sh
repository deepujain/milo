#!/bin/bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Commit the named paths of this Warp Speed checkout, signed and signed off, and push main to its fork.
# Usage: scripts/ws-ship.sh "subject" "body" path...
# Only the paths given are staged, so untracked local files (credentials, scratch folders) are never included.
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -ge 3 ] || { echo 'Usage: scripts/ws-ship.sh "subject" "body" path...' >&2; exit 2; }
subject=$1 body=$2; shift 2
[ "$(git branch --show-current)" = main ] || { echo 'Ship runs on main only.' >&2; exit 2; }
git add -- "$@"
git diff --cached --quiet || git commit -q -S -s -m "$subject" -m "$body"
url=$(git remote get-url origin | sed -E 's#^git@github.com:#https://github.com/#')
git -c credential.helper= -c credential.helper='!gh auth git-credential' push "$url" main:main 2>&1 | tail -1
git log -1 --format='%h %G? %s'
