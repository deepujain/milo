# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import importlib.util
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "render_sweep_card", ROOT / "scripts" / "render_sweep_card.py"
)
assert SPEC and SPEC.loader
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


PAYLOAD = {
    "project": "ts-mono",
    "open": 5,
    "target": 5,
    "healthy": 5,
    "rows": [
        {
            "pr": "#569",
            "request": "Rebase",
            "ci": "10/10 pass",
            "review": "brandly · info",
            "merge": "0 behind · CLEAN",
            "greptile": "None",
            "action": "Rebased · pushed",
            "final": "Healthy",
            "ci_tone": "neutral",
            "final_tone": "success",
        }
    ],
    "evidence": {
        "text": "51/51 checks passed | 0 review threads | 6/6 signatures verified",
        "tone": "success",
    },
    "phases": {
        "maintain": "5 rebased + pushed",
        "self_improve": "No new rule",
        "replenish": "Queue full",
        "base": "f146c1d9",
    },
}


class RenderSweepCardTests(unittest.TestCase):
    def test_design_tokens_are_locked_to_the_approved_card(self) -> None:
        self.assertEqual((MODULE.WIDTH, MODULE.HEIGHT), (1774, 887))
        self.assertEqual(MODULE.PALETTE["canvas"], "#fffdf8")
        self.assertEqual(MODULE.PALETTE["navy"], "#071b41")
        self.assertEqual(MODULE.PALETTE["header"], "#1b3e61")
        self.assertEqual(MODULE.PALETTE["green"], "#25a65f")
        self.assertEqual(MODULE.PALETTE["row_alt"], "#f2f7fc")
        self.assertEqual(MODULE.COLUMN_WIDTHS, (132, 190, 206, 242, 247, 185, 278, 212))
        self.assertEqual(sum(MODULE.COLUMN_WIDTHS), 1692)

    def test_renders_fixed_design_and_user_values(self) -> None:
        svg = MODULE.render_card(PAYLOAD)

        self.assertIn('width="1774" height="887"', svg)
        self.assertIn("#fffdf8", svg)
        self.assertIn("#1b3e61", svg)
        self.assertIn("ts-mono PR Readiness", svg)
        self.assertIn("5/5 PRs Healthy", svg)
        self.assertIn("brandly · info", svg)
        self.assertIn("SELF IMPROVE", svg)
        self.assertIn("51/51 checks passed", svg)

    def test_escapes_untrusted_report_text(self) -> None:
        payload = dict(PAYLOAD)
        payload["project"] = "one & <two>"

        svg = MODULE.render_card(payload)

        self.assertIn("one &amp; &lt;two&gt; PR Readiness", svg)
        self.assertNotIn("one & <two>", svg)

    def test_rejects_project_style_overrides(self) -> None:
        payload = dict(PAYLOAD)
        payload["background"] = "black"

        with self.assertRaisesRegex(MODULE.CardInputError, "data only"):
            MODULE.render_card(payload)

    def test_rejects_more_rows_than_the_fixed_card_can_show(self) -> None:
        payload = dict(PAYLOAD)
        payload["rows"] = PAYLOAD["rows"] * 9

        with self.assertRaisesRegex(MODULE.CardInputError, "between 1 and 8"):
            MODULE.render_card(payload)


if __name__ == "__main__":
    unittest.main()
