#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

# Report whether the latest published NemoClaw PR Review Advisor result belongs
# to the current PR head and whether its blocker gate passed.
set -euo pipefail

PR="${1:?usage: nemoclaw-advisor-status.sh <pr> <head-sha>}"
HEAD_SHA="${2:?}"
REPO="NVIDIA/NemoClaw"

comments=$(gh api "repos/$REPO/issues/$PR/comments" --paginate 2>/dev/null) || {
  printf 'unavailable\t-\t-\n'
  exit 0
}

parsed=$(printf '%s' "$comments" | python3 -c '
import json
import re
import sys

comments = json.load(sys.stdin)
advisor = [
    item for item in comments
    if "<!-- nemoclaw-pr-review-advisor -->" in (item.get("body") or "")
]
if not advisor:
    print("missing\t-\t-")
    raise SystemExit

latest = max(advisor, key=lambda item: item.get("created_at") or "")
body = latest.get("body") or ""
commit = re.search(r"finished for commit `([0-9a-f]+)`", body)
run = re.search(r"github\.com/NVIDIA/NemoClaw/actions/runs/(\d+)", body)
if not commit or not run:
    print("malformed\t-\t-")
else:
    print(f"found\t{commit.group(1)}\t{run.group(1)}")
')

IFS=$'\t' read -r parsed_state evaluated_sha run_id <<<"$parsed"
if [[ "$parsed_state" != "found" || "$HEAD_SHA" != "$evaluated_sha"* ]]; then
  runs=$(gh api \
    "repos/$REPO/actions/workflows/pr-review-advisor.yaml/runs?event=workflow_run&per_page=100" \
    2>/dev/null) || runs=""
  current_run=$(printf '%s' "$runs" | python3 -c '
import json
import sys

pr = sys.argv[1]
head = sys.argv[2]
try:
    runs = json.load(sys.stdin).get("workflow_runs", [])
except (json.JSONDecodeError, AttributeError):
    runs = []
prefix = f"Advisor after CI PR #{pr} head {head} "
matches = [
    run for run in runs
    if (run.get("display_title") or "").startswith(prefix)
    and (run.get("display_title") or "").endswith(" gate true")
]
if matches:
    run = max(matches, key=lambda item: item.get("created_at") or "")
    print("\t".join([
        str(run.get("id") or ""),
        run.get("status") or "unknown",
        run.get("conclusion") or "pending",
    ]))
' "$PR" "$HEAD_SHA")
  if [[ -n "$current_run" ]]; then
    IFS=$'\t' read -r current_run_id current_status current_conclusion <<<"$current_run"
    run_url="https://github.com/$REPO/actions/runs/$current_run_id"
    if [[ "$current_status" != "completed" ]]; then
      printf 'current-%s\t%s\t%s\n' "$current_status" "${HEAD_SHA:0:7}" "$run_url"
      exit 0
    fi
    if [[ "$current_conclusion" == "failure" ]]; then
      artifacts=$(gh api "repos/$REPO/actions/runs/$current_run_id/artifacts" 2>/dev/null) || artifacts=""
      specialist_count=$(printf '%s' "$artifacts" | python3 -c '
import json
import sys
try:
    artifacts = json.load(sys.stdin).get("artifacts", [])
except (json.JSONDecodeError, AttributeError):
    artifacts = []
print(sum(1 for artifact in artifacts if (artifact.get("name") or "").startswith("pr-review-specialist-")))
')
      if [[ "$specialist_count" -gt 0 ]]; then
        state="current-failure-unpublished-findings"
      else
        state="current-infrastructure-failure"
      fi
      printf '%s\t%s\t%s\n' "$state" "${HEAD_SHA:0:7}" "$run_url"
      exit 0
    fi
    printf 'current-%s-unpublished\t%s\t%s\n' \
      "$current_conclusion" "${HEAD_SHA:0:7}" "$run_url"
    exit 0
  fi
  if [[ "$parsed_state" != "found" ]]; then
    printf '%s\t%s\t%s\n' "$parsed_state" "$evaluated_sha" "$run_id"
    exit 0
  fi
fi

jobs=$(gh api "repos/$REPO/actions/runs/$run_id/jobs?per_page=100" 2>/dev/null) || {
  printf 'unavailable\t%s\thttps://github.com/%s/actions/runs/%s\n' \
    "$evaluated_sha" "$REPO" "$run_id"
  exit 0
}

gate=$(printf '%s' "$jobs" | python3 -c '
import json
import sys

jobs = json.load(sys.stdin).get("jobs", [])
matches = [job for job in jobs if job.get("name") == "Require no Advisor blockers"]
print((matches[-1].get("conclusion") if matches else None) or "missing-gate")
')

if [[ "$HEAD_SHA" == "$evaluated_sha"* ]]; then
  freshness="current"
else
  freshness="stale"
fi
printf '%s-%s\t%s\thttps://github.com/%s/actions/runs/%s\n' \
  "$freshness" "$gate" "$evaluated_sha" "$REPO" "$run_id"
