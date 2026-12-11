#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Validate the mandatory user-facing Warp Speed sweep report structure."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path


MATRIX_HEADER_PREFIX = "| Category | Checks included |"
PHASE_HEADER = "| Phase | Result |"
PHASE_SEPARATOR = "| --- | --- |"
REQUIRED_PHASES = ("Repair", "Learn", "Replenish")
REQUIRED_TAIL_CATEGORIES = (
    "Branch currency",
    "Human review",
    "RFR Status",
    "RFM Status",
    "Overall Status",
    "Next Action Item",
)
STATUS_ICONS = ("✅", "⏳", "❌", "🟡", "🔴", "➖", "❓")
REQUIRED_SECTIONS = ("## Validation and receipts", "## External blockers")
CLEANUP_PREFIX = "- Cleanup:"
CLEANUP_ICONS = ("✅", "➖", "🔴")


def _category(cell: str) -> str:
    """Normalize optional Markdown emphasis around a category label."""
    return cell.strip().strip("*").strip()


def validate_report(text: str) -> list[str]:
    """Return human-readable contract violations."""
    lines = [line.rstrip() for line in text.splitlines()]
    errors: list[str] = []

    if not lines or not re.fullmatch(r"# .+ PR Readiness Matrix", lines[0]):
        errors.append("first line must be '# <Project> PR Readiness Matrix'")
    count = r"(?:\d+|unknown)"
    if not any(
        re.fullmatch(rf"Queue: {count}/\d+ open; {count}/\d+ healthy\.", line)
        for line in lines
    ):
        errors.append("missing exact queue summary")
    if not any(line.startswith("Observed: ") and "; base: " in line for line in lines):
        errors.append("missing observed timestamp and base revision")

    matrix_headers = [line for line in lines if line.startswith(MATRIX_HEADER_PREFIX)]
    if len(matrix_headers) != 1:
        errors.append("readiness matrix must contain one Category / Checks included header")
    else:
        header = matrix_headers[0]
        header_cells = header.split("|")[1:-1]
        header_index = lines.index(header)
        if len(header_cells) < 3:
            errors.append("readiness matrix must contain at least one PR column")
        if header_index + 1 >= len(lines):
            errors.append("readiness matrix separator is missing")
            return errors
        separator_cells = lines[header_index + 1].split("|")[1:-1]
        if len(separator_cells) != len(header_cells) or any(
            cell.strip() != "---" for cell in separator_cells
        ):
            errors.append("readiness matrix separator does not match its columns")
        row_index = header_index + 2
        if row_index >= len(lines) or not lines[row_index].startswith("|"):
            errors.append("readiness matrix must contain category rows")
        else:
            matrix_rows = []
            while row_index < len(lines) and lines[row_index].startswith("|"):
                matrix_rows.append(lines[row_index])
                row_index += 1
            if any(len(row.split("|")[1:-1]) != len(header_cells) for row in matrix_rows):
                errors.append("every readiness row must match the matrix column count")
            row_cells = [row.split("|")[1:-1] for row in matrix_rows]
            categories = [_category(cells[0]) for cells in row_cells]
            tail_size = len(REQUIRED_TAIL_CATEGORIES)
            if len(categories) <= tail_size:
                errors.append("readiness matrix must include project-specific check categories")
            if tuple(categories[-tail_size:]) != REQUIRED_TAIL_CATEGORIES:
                errors.append("readiness matrix must end with the canonical status categories")
            if any(
                not cell.strip().startswith(STATUS_ICONS)
                for cells in row_cells
                for cell in cells[2:]
            ):
                errors.append("every PR-state cell must begin with a canonical status icon")

    if lines.count(PHASE_HEADER) != 1:
        errors.append("phase table must contain the exact header once")
    elif lines.index(PHASE_HEADER) + 1 >= len(lines) or lines[lines.index(PHASE_HEADER) + 1] != PHASE_SEPARATOR:
        errors.append("phase table separator is invalid")

    for phase in REQUIRED_PHASES:
        if not any(re.match(rf"\| {re.escape(phase)} \| .+ \|$", line) for line in lines):
            errors.append(f"missing {phase} phase result")
    for section in REQUIRED_SECTIONS:
        if lines.count(section) != 1:
            errors.append(f"missing required section: {section}")

    errors.extend(_cleanup_errors(lines))
    return errors


def _cleanup_errors(lines: list[str]) -> list[str]:
    """Require one cleanup result, and no Ready overall status over a failed cleanup."""
    if lines.count(REQUIRED_SECTIONS[0]) != 1:
        return []
    start = lines.index(REQUIRED_SECTIONS[0]) + 1
    end = next((i for i in range(start, len(lines)) if lines[i].startswith("## ")), len(lines))
    cleanup = [line for line in lines[start:end] if line.startswith(CLEANUP_PREFIX)]
    if len(cleanup) != 1:
        return ["Validation and receipts must contain exactly one '- Cleanup:' line"]
    result = cleanup[0][len(CLEANUP_PREFIX):].strip()
    if not result.startswith(CLEANUP_ICONS) or len(result) < 3:
        return ["Cleanup line must begin with ✅, ➖ or 🔴 and name what was removed or left"]
    if result.startswith("🔴"):
        for line in lines:
            cells = line.split("|")[1:-1]
            if len(cells) > 2 and _category(cells[0]) == "Overall Status":
                if any(cell.strip().startswith("✅") for cell in cells[2:]):
                    return ["Overall Status cannot be ✅ while cleanup is 🔴"]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="Markdown report path, or - for stdin")
    args = parser.parse_args()
    text = sys.stdin.read() if args.report == "-" else Path(args.report).read_text(encoding="utf-8")
    errors = validate_report(text)
    if errors:
        for error in errors:
            print(f"sweep output contract: {error}", file=sys.stderr)
        return 1
    print("Warp Speed sweep output verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
