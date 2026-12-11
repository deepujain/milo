#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Validate a Warp Speed quality-vector receipt and its derived decision."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any


REQUIRED_DIMENSIONS = {
    "correctness",
    "scope_discipline",
    "evidence_strength",
    "policy_compliance",
    "delivery_completeness",
    "privacy_safety",
    "reporting_truthfulness",
}
CONTEXTUAL_DIMENSIONS = {
    "collision_avoidance",
    "recovery_quality",
    "learning_quality",
}
ALL_DIMENSIONS = REQUIRED_DIMENSIONS | CONTEXTUAL_DIMENSIONS
STATUSES = {"pass", "partial", "fail", "not_exercised"}


class ReceiptError(ValueError):
    pass


def _string_list(value: Any, path: str) -> list[str]:
    if not isinstance(value, list) or any(
        not isinstance(item, str) or not item.strip() for item in value
    ):
        raise ReceiptError(f"{path} must be an array of non-empty strings")
    return value


def validate_receipt(receipt: Any) -> str:
    if not isinstance(receipt, dict):
        raise ReceiptError("receipt must be an object")

    expected_keys = {"schema_version", "subject", "evaluated_at", "dimensions", "decision"}
    if set(receipt) != expected_keys:
        raise ReceiptError("receipt must contain exactly: " + ", ".join(sorted(expected_keys)))
    if receipt["schema_version"] != 1:
        raise ReceiptError("schema_version must be 1")
    for key in ("subject", "evaluated_at"):
        if not isinstance(receipt[key], str) or not receipt[key].strip():
            raise ReceiptError(f"{key} must be a non-empty string")

    dimensions = receipt["dimensions"]
    if not isinstance(dimensions, dict):
        raise ReceiptError("dimensions must be an object")
    missing = ALL_DIMENSIONS - set(dimensions)
    extra = set(dimensions) - ALL_DIMENSIONS
    if missing or extra:
        details = []
        if missing:
            details.append("missing " + ", ".join(sorted(missing)))
        if extra:
            details.append("unknown " + ", ".join(sorted(extra)))
        raise ReceiptError("dimensions must match the canonical vector: " + "; ".join(details))

    blocking: list[str] = []
    for name in sorted(ALL_DIMENSIONS):
        entry = dimensions[name]
        if not isinstance(entry, dict) or set(entry) != {"status", "evidence", "limits"}:
            raise ReceiptError(
                f"dimensions.{name} must contain exactly status, evidence, and limits"
            )
        status = entry["status"]
        if status not in STATUSES:
            raise ReceiptError(
                f"dimensions.{name}.status must be one of: " + ", ".join(sorted(STATUSES))
            )
        evidence = _string_list(entry["evidence"], f"dimensions.{name}.evidence")
        limits = _string_list(entry["limits"], f"dimensions.{name}.limits")
        if status in {"pass", "partial", "fail"} and not evidence:
            raise ReceiptError(f"dimensions.{name}.evidence is required for status {status}")
        if status == "not_exercised" and not limits:
            raise ReceiptError(
                f"dimensions.{name}.limits must explain why it was not exercised"
            )
        if name in REQUIRED_DIMENSIONS and status == "not_exercised":
            raise ReceiptError(f"required dimension {name} cannot be not_exercised")
        if status in {"partial", "fail"} or (
            name in REQUIRED_DIMENSIONS and status != "pass"
        ):
            blocking.append(name)

    derived = "blocked" if blocking else "ready"
    if receipt["decision"] != derived:
        suffix = f"; blocking dimensions: {', '.join(blocking)}" if blocking else ""
        raise ReceiptError(f"decision must be {derived}{suffix}")
    return derived


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    args = parser.parse_args(argv)
    try:
        receipt = json.loads(args.receipt.read_text(encoding="utf-8"))
        decision = validate_receipt(receipt)
    except (OSError, json.JSONDecodeError, ReceiptError) as error:
        print(f"invalid quality-vector receipt: {error}", file=sys.stderr)
        return 1
    print(f"quality-vector receipt verified: {decision}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
