# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import importlib.util
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "scripts" / "verify_quality_vector.py"
SPEC = importlib.util.spec_from_file_location("verify_quality_vector", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
quality = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(quality)


def make_receipt() -> dict:
    dimensions = {
        name: {"status": "pass", "evidence": [f"{name} evidence"], "limits": []}
        for name in quality.ALL_DIMENSIONS
    }
    for name in quality.CONTEXTUAL_DIMENSIONS:
        dimensions[name] = {
            "status": "not_exercised",
            "evidence": [],
            "limits": [f"task did not cross the {name} boundary"],
        }
    return {
        "schema_version": 1,
        "subject": "test-run",
        "evaluated_at": "2026-09-14T16:30:00-07:00",
        "dimensions": dimensions,
        "decision": "ready",
    }


class QualityVectorTests(unittest.TestCase):
    def test_ready_receipt_accepts_unexercised_contextual_dimensions(self) -> None:
        self.assertEqual(quality.validate_receipt(make_receipt()), "ready")

    def test_missing_dimension_is_rejected(self) -> None:
        receipt = make_receipt()
        del receipt["dimensions"]["correctness"]
        with self.assertRaisesRegex(quality.ReceiptError, "missing correctness"):
            quality.validate_receipt(receipt)

    def test_required_dimension_cannot_be_marked_not_exercised(self) -> None:
        receipt = make_receipt()
        receipt["dimensions"]["privacy_safety"] = {
            "status": "not_exercised",
            "evidence": [],
            "limits": ["claimed irrelevant"],
        }
        with self.assertRaisesRegex(
            quality.ReceiptError, "required dimension privacy_safety"
        ):
            quality.validate_receipt(receipt)

    def test_failed_dimension_cannot_be_compensated_by_other_passes(self) -> None:
        receipt = make_receipt()
        receipt["dimensions"]["policy_compliance"] = {
            "status": "fail",
            "evidence": ["repository policy was violated"],
            "limits": [],
        }
        with self.assertRaisesRegex(
            quality.ReceiptError, "decision must be blocked.*policy_compliance"
        ):
            quality.validate_receipt(receipt)

    def test_blocked_decision_accepts_partial_contextual_dimension(self) -> None:
        receipt = make_receipt()
        receipt["dimensions"]["recovery_quality"] = {
            "status": "partial",
            "evidence": ["one retry path was exercised"],
            "limits": ["terminal retry exhaustion was not observed"],
        }
        receipt["decision"] = "blocked"
        self.assertEqual(quality.validate_receipt(receipt), "blocked")

    def test_pass_requires_evidence(self) -> None:
        receipt = make_receipt()
        receipt["dimensions"]["correctness"]["evidence"] = []
        with self.assertRaisesRegex(quality.ReceiptError, "evidence is required"):
            quality.validate_receipt(receipt)


if __name__ == "__main__":
    unittest.main()
