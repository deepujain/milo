#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Render the canonical Warp Speed sweep card as deterministic SVG.

Project adapters provide report values only.  This module owns every visual
choice so the same sweep has the same appearance in every repository.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape


WIDTH = 1774
HEIGHT = 887
MAX_ROWS = 8

ROW_FIELDS = ("pr", "request", "ci", "review", "merge", "greptile", "action", "final")
TOP_LEVEL_FIELDS = {"project", "open", "target", "healthy", "rows", "evidence", "phases"}
PHASE_FIELDS = {"maintain", "self_improve", "replenish", "base"}
TONE_FIELDS = {"ci_tone", "final_tone"}
TONES = {"success", "warning", "danger", "neutral"}

PALETTE = {
    "canvas": "#fffdf8",
    "surface": "#fffefa",
    "border": "#ccd8e5",
    "grid": "#d8e2eb",
    "navy": "#071b41",
    "header": "#1b3e61",
    "muted": "#72839d",
    "row_alt": "#f2f7fc",
    "blue": "#1976e9",
    "green": "#25a65f",
    "green_pale": "#e9f7ed",
    "green_border": "#bfe7cd",
    "amber": "#a5640b",
    "amber_pale": "#fff4dc",
    "amber_border": "#ecd39e",
    "danger": "#bb3535",
    "danger_pale": "#fdecec",
    "danger_border": "#efc2c2",
}

COLUMN_WIDTHS = (132, 190, 206, 242, 247, 185, 278, 212)
COLUMN_LIMITS = (8, 15, 16, 20, 21, 14, 22, 16)
COLUMN_HEADERS = ("PR", "REQUEST", "CI", "REVIEW", "MERGE", "GREPTILE", "ACTION", "FINAL")


class CardInputError(ValueError):
    """Raised when normalized sweep-card input is invalid."""


def _text(value: Any, path: str) -> str:
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        raise CardInputError(f"{path} must be a string or integer")
    rendered = str(value).strip()
    if not rendered:
        raise CardInputError(f"{path} must not be empty")
    return rendered


def _tone(value: Any, path: str) -> str:
    if value is None:
        return "neutral"
    if value not in TONES:
        raise CardInputError(f"{path} must be one of: {', '.join(sorted(TONES))}")
    return str(value)


def _truncate(value: str, limit: int) -> str:
    if len(value) <= limit:
        return value
    return value[: max(1, limit - 1)].rstrip() + "…"


def validate_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise CardInputError("input must be a JSON object")

    unknown = set(payload) - TOP_LEVEL_FIELDS
    if unknown:
        raise CardInputError(
            "project adapters may supply data only; unsupported top-level fields: "
            + ", ".join(sorted(unknown))
        )

    for field in TOP_LEVEL_FIELDS:
        if field not in payload:
            raise CardInputError(f"missing required field: {field}")

    rows = payload["rows"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_ROWS:
        raise CardInputError(f"rows must contain between 1 and {MAX_ROWS} items")

    normalized_rows: list[dict[str, str]] = []
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            raise CardInputError(f"rows[{index}] must be an object")
        unknown_row = set(row) - set(ROW_FIELDS) - TONE_FIELDS
        if unknown_row:
            raise CardInputError(
                f"rows[{index}] contains unsupported fields: "
                + ", ".join(sorted(unknown_row))
            )
        normalized = {
            field: _text(row.get(field), f"rows[{index}].{field}") for field in ROW_FIELDS
        }
        normalized["ci_tone"] = _tone(row.get("ci_tone"), f"rows[{index}].ci_tone")
        final_tone = row.get("final_tone")
        if final_tone is None and normalized["final"].casefold() == "healthy":
            final_tone = "success"
        normalized["final_tone"] = _tone(final_tone, f"rows[{index}].final_tone")
        normalized_rows.append(normalized)

    evidence = payload["evidence"]
    if not isinstance(evidence, dict):
        raise CardInputError("evidence must be an object")
    unknown_evidence = set(evidence) - {"text", "tone"}
    if unknown_evidence:
        raise CardInputError(
            "evidence contains unsupported fields: " + ", ".join(sorted(unknown_evidence))
        )

    phases = payload["phases"]
    if not isinstance(phases, dict):
        raise CardInputError("phases must be an object")
    if set(phases) != PHASE_FIELDS:
        missing = PHASE_FIELDS - set(phases)
        extra = set(phases) - PHASE_FIELDS
        details = []
        if missing:
            details.append("missing " + ", ".join(sorted(missing)))
        if extra:
            details.append("unsupported " + ", ".join(sorted(extra)))
        raise CardInputError("phases fields are invalid: " + "; ".join(details))

    return {
        "project": _text(payload["project"], "project"),
        "open": _text(payload["open"], "open"),
        "target": _text(payload["target"], "target"),
        "healthy": _text(payload["healthy"], "healthy"),
        "rows": normalized_rows,
        "evidence": {
            "text": _text(evidence.get("text"), "evidence.text"),
            "tone": _tone(evidence.get("tone"), "evidence.tone"),
        },
        "phases": {
            field: _text(phases[field], f"phases.{field}") for field in PHASE_FIELDS
        },
    }


def _status_icon(x: float, y: float, tone: str) -> str:
    if tone == "neutral":
        return ""
    color = {
        "success": PALETTE["green"],
        "warning": PALETTE["amber"],
        "danger": PALETTE["danger"],
    }[tone]
    if tone == "success":
        glyph = (
            f'<path d="M{x - 9:g} {y:g}l6 6 11-14" fill="none" stroke="#ffffff" '
            'stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
        )
    else:
        glyph = f'<text x="{x:g}" y="{y + 7:g}" text-anchor="middle" class="status-glyph">!</text>'
    return f'<circle cx="{x:g}" cy="{y:g}" r="20" fill="{color}"/>{glyph}'


def _tone_color(tone: str) -> str:
    return {
        "success": PALETTE["green"],
        "warning": PALETTE["amber"],
        "danger": PALETTE["danger"],
        "neutral": PALETTE["navy"],
    }[tone]


def render_card(raw_payload: Any) -> str:
    data = validate_payload(raw_payload)
    project = _truncate(data["project"], 31)
    title_text = f"{project} PR Readiness"
    title = escape(title_text)
    title_size = 54 if len(title_text) <= 29 else 46 if len(title_text) <= 36 else 40
    open_counter = f'{data["open"]}/{data["target"]} PRs'
    healthy_counter = f'{data["healthy"]}/{data["target"]} PRs Healthy'
    open_counter_size = 35 if len(open_counter) <= 9 else 27
    healthy_counter_size = 35 if len(healthy_counter) <= 16 else 27

    table_x = 41
    table_y = 148
    table_width = sum(COLUMN_WIDTHS)
    table_height = 445
    header_height = 68
    rows = data["rows"]
    row_height = (table_height - header_height) / len(rows)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" '
        f'viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-labelledby="title desc">',
        f"<title id=\"title\">{title}</title>",
        f'<desc id="desc">{escape(data["open"])} of {escape(data["target"])} pull requests open; '
        f'{escape(data["healthy"])} healthy.</desc>',
        "<style>",
        'text { font-family: Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }',
        f'.navy {{ fill: {PALETTE["navy"]}; }}',
        f'.muted {{ fill: {PALETTE["muted"]}; }}',
        ".table-head { fill: #ffffff; font-size: 24px; font-weight: 750; letter-spacing: .2px; }",
        f'.cell {{ fill: {PALETTE["navy"]}; font-size: 25px; font-weight: 500; }}',
        ".cell-small { font-size: 23px; }",
        ".phase-label { font-size: 22px; font-weight: 750; letter-spacing: .25px; }",
        ".phase-value { font-size: 29px; font-weight: 750; }",
        '.status-glyph { fill: #ffffff; font-size: 28px; font-weight: 800; }',
        "</style>",
        f'<rect width="{WIDTH}" height="{HEIGHT}" fill="{PALETTE["canvas"]}"/>',
        f'<rect x="15" y="15" width="1744" height="856" rx="14" fill="{PALETTE["surface"]}" '
        f'stroke="{PALETTE["border"]}" stroke-width="1.5"/>',
        f'<text x="48" y="104" class="navy" font-size="{title_size}" font-weight="800">{title}</text>',
        f'<rect x="1175" y="46" width="191" height="76" rx="11" fill="{PALETTE["surface"]}" '
        f'stroke="#52749c" stroke-width="2"/>',
        f'<text x="1270.5" y="98" text-anchor="middle" class="navy" font-size="{open_counter_size}" font-weight="780">'
        f'{escape(open_counter)}</text>',
        f'<rect x="1398" y="46" width="330" height="76" rx="11" fill="{PALETTE["surface"]}" '
        f'stroke="#52749c" stroke-width="2"/>',
        f'<text x="1563" y="98" text-anchor="middle" class="navy" font-size="{healthy_counter_size}" font-weight="780">'
        f'{escape(healthy_counter)}</text>',
        f'<rect x="{table_x}" y="{table_y}" width="{table_width}" height="{table_height}" rx="11" '
        f'fill="#ffffff" stroke="{PALETTE["border"]}" stroke-width="1.5"/>',
        f'<path d="M{table_x + 11} {table_y}h{table_width - 22}a11 11 0 0 1 11 11v57H{table_x}v-57a11 11 0 0 1 11-11z" '
        f'fill="{PALETTE["header"]}"/>',
    ]

    cursor_x = table_x
    for header, width in zip(COLUMN_HEADERS, COLUMN_WIDTHS):
        parts.append(
            f'<text x="{cursor_x + width / 2:g}" y="193" text-anchor="middle" class="table-head">{header}</text>'
        )
        cursor_x += width

    for index, row in enumerate(rows):
        row_y = table_y + header_height + index * row_height
        fill = "#ffffff" if index % 2 == 0 else PALETTE["row_alt"]
        parts.append(
            f'<rect x="{table_x}" y="{row_y:g}" width="{table_width}" height="{row_height:g}" fill="{fill}"/>'
        )
        if index:
            parts.append(
                f'<line x1="{table_x}" y1="{row_y:g}" x2="{table_x + table_width}" y2="{row_y:g}" '
                f'stroke="{PALETTE["grid"]}"/>'
            )

        baseline = row_y + row_height / 2 + 9
        cursor_x = table_x
        for column_index, (field, width, limit) in enumerate(
            zip(ROW_FIELDS, COLUMN_WIDTHS, COLUMN_LIMITS)
        ):
            value = escape(_truncate(row[field], limit))
            text_x = cursor_x + width / 2
            anchor = "middle"
            css_class = "cell"
            fill_attr = ""
            weight = ""

            if field == "pr":
                fill_attr = f' fill="{PALETTE["blue"]}"'
                weight = ' font-weight="750"'
            elif field == "ci" and row["ci_tone"] != "neutral":
                fill_attr = f' fill="{_tone_color(row["ci_tone"])}"'
                weight = ' font-weight="700"'
            elif field == "final":
                tone = row["final_tone"]
                if tone != "neutral":
                    icon_x = cursor_x + 58
                    parts.append(_status_icon(icon_x, row_y + row_height / 2, tone))
                    text_x = cursor_x + 93
                    anchor = "start"
                    fill_attr = f' fill="{_tone_color(tone)}"' if tone != "success" else ""
                weight = ' font-weight="650"'
            elif column_index in {3, 4, 6}:
                css_class += " cell-small"

            parts.append(
                f'<text x="{text_x:g}" y="{baseline:g}" text-anchor="{anchor}" class="{css_class}"'
                f'{fill_attr}{weight}>{value}</text>'
            )
            cursor_x += width

    boundary_x = table_x
    for width in COLUMN_WIDTHS[:-1]:
        boundary_x += width
        parts.append(
            f'<line x1="{boundary_x}" y1="148" x2="{boundary_x}" y2="593" '
            f'stroke="{PALETTE["grid"]}"/>'
        )

    evidence = data["evidence"]
    evidence_tone = evidence["tone"]
    evidence_colors = {
        "success": (PALETTE["green_pale"], PALETTE["green_border"], PALETTE["green"]),
        "warning": (PALETTE["amber_pale"], PALETTE["amber_border"], PALETTE["amber"]),
        "danger": (PALETTE["danger_pale"], PALETTE["danger_border"], PALETTE["danger"]),
        "neutral": (PALETTE["row_alt"], PALETTE["border"], PALETTE["muted"]),
    }[evidence_tone]
    parts.extend(
        [
            f'<rect x="41" y="613" width="1693" height="82" rx="11" fill="{evidence_colors[0]}" '
            f'stroke="{evidence_colors[1]}" stroke-width="1.5"/>',
            _status_icon(91, 654, evidence_tone),
            f'<text x="134" y="665" class="navy" font-size="28" font-weight="750">'
            f'{escape(_truncate(evidence["text"], 95))}</text>',
        ]
    )

    phase_specs = (
        ("MAINTAIN", data["phases"]["maintain"]),
        ("SELF IMPROVE", data["phases"]["self_improve"]),
        ("REPLENISH", data["phases"]["replenish"]),
        ("BASE", data["phases"]["base"]),
    )
    card_x = 41.0
    card_width = 411.25
    for label, value in phase_specs:
        parts.extend(
            [
                f'<rect x="{card_x:g}" y="714" width="{card_width:g}" height="130" rx="11" '
                f'fill="{PALETTE["surface"]}" stroke="{PALETTE["border"]}" stroke-width="2"/>',
                f'<text x="{card_x + 36:g}" y="762" class="muted phase-label">{label}</text>',
                f'<text x="{card_x + 36:g}" y="811" class="navy phase-value">'
                f'{escape(_truncate(value, 22))}</text>',
            ]
        )
        card_x += card_width + 16

    parts.append("</svg>")
    return "\n".join(parts) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="normalized sweep-card JSON")
    parser.add_argument("output", type=Path, help="output .svg path")
    args = parser.parse_args(argv)

    if args.output.suffix.casefold() != ".svg":
        parser.error("output path must end in .svg")

    try:
        payload = json.loads(args.input.read_text(encoding="utf-8"))
        svg = render_card(payload)
    except (OSError, json.JSONDecodeError, CardInputError) as exc:
        print(f"render_sweep_card.py: {exc}", file=sys.stderr)
        return 2

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(svg, encoding="utf-8")
    print(args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
