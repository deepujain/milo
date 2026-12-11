# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The legacy rebase helper must not mutate a NemoClaw candidate."""

import os
from pathlib import Path
import subprocess
import shutil
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class NemoClawPolicyHandoffTests(unittest.TestCase):
    def test_untracked_queue_stops_without_inspection_or_completion(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            scripts = directory / "scripts"
            scripts.mkdir()
            clone = directory / "clone"
            (clone / ".git").mkdir(parents=True)
            wrapper = scripts / "sweep-maintain.sh"
            wrapper.write_text((ROOT / "scripts/sweep-maintain.sh").read_text().replace(
                '$WARPSPEED_CHECKOUTS/worktrees/nvidia/nemoclaw', str(clone)))
            shutil.copy2(ROOT / "scripts/sweep-maintain-pr.sh", scripts)
            shutil.copy2(ROOT / "scripts/warpspeed-user.sh", scripts)
            log = scripts / "sweep-log.sh"
            log.write_text('#!/bin/sh\nprintf "%s\\n" "$*"\n')
            log.chmod(0o755)
            # Unexpected status/notification calls are observable failures.
            calls = directory / "unexpected-calls"
            for command in ("sweep-status.sh", "sweep-notify.sh"):
                stub = scripts / command
                stub.write_text('#!/bin/sh\nprintf "%s\\n" "$0" >> "$CALLS"\nexit 99\n')
                stub.chmod(0o755)
            gh = directory / "gh"
            gh.write_text('#!/bin/sh\nprintf "%s\\n" gh >> "$CALLS"\nexit 99\n')
            gh.chmod(0o755)
            result = subprocess.run(
                ["/bin/bash", str(wrapper), "nemoclaw"],
                env={**os.environ, "PATH": f"{directory}:{os.environ['PATH']}",
                     "CALLS": str(calls), "WARPSPEED_RUN_ID": "",
                     "WARPSPEED_GITHUB": "octo", "WARPSPEED_NAME": "Octo Cat", "WARPSPEED_EMAIL": "octo@example.com", "WARPSPEED_RUNTIME_DIR": str(directory / "runtime")},
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("tracking is disabled", result.stderr)
            self.assertNotIn("MAINTAIN_PUSHED", result.stdout)
            self.assertFalse(calls.exists(), "Handoff emitted completion status/notification")

    def test_handoff_precedes_git_github_and_filesystem_mutation(self):
        for repo in ("NVIDIA/NemoClaw", "nvidia/nemoclaw", "NVIDIA/NEMOCLAW"):
            with self.subTest(repo=repo), tempfile.TemporaryDirectory() as tmp:
                directory = Path(tmp)
                calls = directory / "calls"
                # These commands must never be reached, even with a valid clone.
                for command in ("git", "gh"):
                    shim = directory / command
                    shim.write_text('#!/bin/sh\nprintf "%s\\n" "$0 $*" >> "$CALLS"\nexit 99\n')
                    shim.chmod(0o755)
                clone = directory / "clone"
                (clone / ".git").mkdir(parents=True)
                before = sorted(str(p.relative_to(directory)) for p in directory.rglob("*"))
                result = subprocess.run(
                    ["/bin/bash", str(ROOT / "scripts/sweep-maintain-pr.sh"),
                     repo, "123", "fix/example", str(clone)],
                    env={**os.environ, "PATH": f"{directory}:{os.environ['PATH']}",
                         "CALLS": str(calls), "WARPSPEED_WORKTREES": str(directory / "worktrees")},
                    capture_output=True, text=True, check=False,
                )
                self.assertEqual(result.returncode, 3, result.stderr)
                self.assertIn("POLICY_HANDOFF", result.stderr)
                self.assertFalse(calls.exists(), "Git/GitHub was invoked before handoff")
                self.assertEqual(before, sorted(str(p.relative_to(directory)) for p in directory.rglob("*")))


if __name__ == "__main__":
    unittest.main()
