---
name: nvidiagpubeat
description: Maintain the existing eBay nvidiagpubeat PRs through repository-owned checks and review.
---

# nvidiagpubeat

Canonical repository: https://github.com/eBay/nvidiagpubeat
Target branch: `master`

This project is repair only. The user authorized the existing PRs #38, #39,
#40, #41 and #42 on 2026-11-30, after the first repair group reaches RFR.
Do not select new issues, open replacement PRs, or merge.

Read the current repository policy and PR feedback before each repair. The
README describes a legacy GOPATH/Glide build using Elastic Beats 6.5 on master;
withBeats7.3 is a separate compatibility branch. The root Makefile includes
vendor/github.com/elastic/beats/libbeat/scripts/Makefile, so verify the actual
vendored targets and pinned toolchain before choosing checks. Keep any setup
inside the project's configured worktree and approved test environment. Do not
run the historical README's sudo installer commands on the host.

For the driver-version, template and compute-process parsing fixes, add or reuse
focused regression coverage with captured command output. A CUDA GPU is not a
blanket prerequisite for parser or documentation checks. Read current CI and
require the checks and independent review applicable to the exact PR head.
Report unavailable legacy dependencies as missing evidence, not as a passing
check or an established upstream defect. Preserve published work and the
repository's signing, review and guarded publication requirements.

Use the [shared contribution protocol](../../references/contribution-quality.md)
and [readiness output contract](../../references/sweep-output-contract.md).
