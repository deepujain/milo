from __future__ import annotations

import importlib.util
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "verify_sweep_output", ROOT / "scripts" / "verify_sweep_output.py"
)
assert SPEC and SPEC.loader
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


VALID_REPORT = """# Example PR Readiness Matrix

Queue: 5/5 open; 4/5 healthy.
Observed: 2026-09-10T12:00:00Z; base: abc123.

## PR Readiness Matrix

| Category | Checks included | #1 |
| --- | --- | --- |
| Project lint | Ruff and formatting | ✅ Passed |
| Project tests | Unit and integration tests | ✅ Passed |
| **Branch currency** | Behind and conflicts | ✅ Current; behind 0; mergeable |
| **Human review** | Approval | ⏳ Review required |
| **RFR Status** | Open PR | ✅ RFR |
| **RFM Status** | Approved PR | ❌ Not RFM |
| **Overall Status** | Current readiness | 🟡 RFR; review blocked |
| **Next Action Item** | Remaining action | ⏳ Maintainer: approve |

| Phase | Result |
| --- | --- |
| Repair | Refreshed one PR; no contributor-owned repair remained. |
| Learn | No skill update: no durable evidence. |
| Replenish | Verified no-op at target. |

## Validation and receipts

- Receipt.

## External blockers

- None.
"""


class VerifySweepOutputTests(unittest.TestCase):
    def test_valid_report(self) -> None:
        self.assertEqual(MODULE.validate_report(VALID_REPORT), [])

    def test_requires_pr_column(self) -> None:
        report = VALID_REPORT.replace("| Category | Checks included | #1 |", "| Category | Checks included |")
        self.assertIn(
            "readiness matrix must contain at least one PR column",
            MODULE.validate_report(report),
        )

    def test_accepts_unknown_counts_when_live_state_is_unavailable(self) -> None:
        report = VALID_REPORT.replace(
            "Queue: 5/5 open; 4/5 healthy.",
            "Queue: unknown/5 open; unknown/5 healthy.",
        )
        self.assertEqual(MODULE.validate_report(report), [])

    def test_requires_replenish_result(self) -> None:
        report = VALID_REPORT.replace("| Replenish | Verified no-op at target. |\n", "")
        self.assertIn("missing Replenish phase result", MODULE.validate_report(report))

    def test_requires_consistent_matrix_width(self) -> None:
        report = VALID_REPORT.replace(
            "| Project tests | Unit and integration tests | ✅ Passed |",
            "| Project tests | ✅ Passed |",
        )
        self.assertIn(
            "every readiness row must match the matrix column count",
            MODULE.validate_report(report),
        )

    def test_requires_repair_phase(self) -> None:
        report = VALID_REPORT.replace(
            "| Repair | Refreshed one PR; no contributor-owned repair remained. |\n",
            "",
        )
        self.assertIn("missing Repair phase result", MODULE.validate_report(report))

    def test_requires_next_action_category(self) -> None:
        report = VALID_REPORT.replace("| **Next Action Item** | Remaining action | ⏳ Maintainer: approve |\n", "")
        self.assertIn(
            "readiness matrix must end with the canonical status categories",
            MODULE.validate_report(report),
        )

    def test_requires_project_specific_check_category(self) -> None:
        report = VALID_REPORT.replace(
            "| Project lint | Ruff and formatting | ✅ Passed |\n"
            "| Project tests | Unit and integration tests | ✅ Passed |\n",
            "",
        )
        self.assertIn(
            "readiness matrix must include project-specific check categories",
            MODULE.validate_report(report),
        )

    def test_requires_status_icon_in_every_pr_cell(self) -> None:
        report = VALID_REPORT.replace(
            "| Project lint | Ruff and formatting | ✅ Passed |",
            "| Project lint | Ruff and formatting | Passed |",
        )
        self.assertIn(
            "every PR-state cell must begin with a canonical status icon",
            MODULE.validate_report(report),
        )


if __name__ == "__main__":
    unittest.main()
