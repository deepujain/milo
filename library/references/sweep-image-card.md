# Sweep Image Card

This is the optional compact presentation for a completed sweep. The
project-specific readiness matrix is the default for every project; render this
image only when the user explicitly requests an image or both forms. Render it
only after the final live refresh and canonical Markdown receipt validation.
The validated receipt and its verification evidence are the sole data source.
Do not re-interpret or improve their claims while making the image.

## Cross-project design lock

Render every card with:

```bash
python3 <starfighter-root>/scripts/render_sweep_card.py <data.json> <card.svg>
```

`<starfighter-root>` is the parent directory of the loaded `starfighter/SKILL.md`. Resolve
it from the skill location even when the shell is inside Airflow, Leaflet, or
another target checkout.

The renderer is the design source of truth. Project skills and sweep agents may
only provide the normalized data below. They must not provide or override CSS,
colors, dimensions, fonts, spacing, borders, column widths, icons, or layout.
Do not use a project-authored SVG, HTML/CSS template, image-generation prompt,
or built-in image generation for the optional card. This boundary prevents
Airflow, Leaflet, ts-mono, and every other adapter from drifting into a separate
visual style.

## Delivery invariant

Deliver exactly one image for one sweep. A rendered draft, retry, comparison,
or rejected variant is not user-facing output and must never be emitted into
the conversation. Generate and inspect candidates privately; only after one
candidate passes text, truthfulness, and visual-system checks may the agent
emit that single approved image. If a candidate fails, regenerate privately.
Do not display both the failed candidate and its replacement, or place two
images side by side. The detailed receipt remains private unless the user
explicitly selected detailed or both output forms.

## Card schema

The renderer uses this fixed visual system. It is not a suggestion:

- Canvas: exactly `1774x887`; warm off-white `#fffdf8`; pale rounded outer
  border.
- Typography: dark navy `#071b41`, readable sans-serif; solid navy table header
  `#1b3e61`.
- Rows: white and pale blue-gray `#f2f7fc`, alternating, with thin `#d8e2eb`
  separators.
- Success: restrained green `#25a65f`; pale-green evidence strip `#e9f7ed`.
- Layout: title upper left; two navy outlined counters upper right; fixed
  compact eight-column summary table; one evidence strip; four equal bottom cards.

Green circular checks appear only beside verified-success final states and on a
verified-success evidence strip. Use amber for pending or approval-gated state,
red for failed state, and navy/gray for neutral or unknown state.

The intended visual character is a polished light productivity report, not a
developer-console or operations-monitoring screen. Do not use black or dark
overall backgrounds, green vertical accent bars, dark cards, gradients, logos,
illustrations, watermarks, or decorative charts.

- Title: `<Project> PR Readiness`.
- Top counters: `<open>/<target> PRs` and
  `<healthy>/<target> PRs Healthy`.
- Main table headers, in this exact order: `PR`, `REQUEST`, `CI`, `REVIEW`,
  `MERGE`, `GREPTILE`, `ACTION`, `FINAL`.
- Main table: one terse row per authored open PR, preserving the report's row
  order and truthfully abbreviating its eight corresponding columns.
- Evidence strip: total successful checks, review-thread count, and verified
  signature count when those totals are known. Show pending, failed, or unknown
  evidence explicitly instead of using a success treatment.
- Bottom phases: four equal cards labeled `MAINTAIN`, `SELF IMPROVE`,
  `REPLENISH`, and `BASE`. `SELF IMPROVE` is the image label for the canonical
  Markdown `Learn` phase; never rename the Markdown phase itself. Use the short
  upstream base revision.

Keep table cells compact. Prefer phrases such as `None`, `10/10 pass`, `No
feedback`, `0 behind · CLEAN`, `Audited · no change`, and `Healthy` only when
the validated report supports them. Identify a reviewer when the report does,
for example `Historical @review`, without adding conversation text or URLs.

## Normalized renderer input

Create a temporary JSON file with exactly these fields. This JSON is a render
input, not a second source of truth; every value must be a faithful, terse
abbreviation of the validated receipt.

```json
{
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
      "final_tone": "success"
    }
  ],
  "evidence": {
    "text": "51/51 checks passed | 0 review threads | 6/6 signatures verified",
    "tone": "success"
  },
  "phases": {
    "maintain": "Sweep + Action complete",
    "self_improve": "No new rule",
    "replenish": "Queue full",
    "base": "f146c1d9"
  }
}
```

Allowed tones are `success`, `warning`, `danger`, and `neutral`. Omit a row tone
only for a neutral cell; `Healthy` infers a successful final tone. The renderer
rejects unknown fields, including attempted style overrides, and accepts one to
eight rows. If the report has more than eight authored open PRs, use the
detailed table because the fixed card cannot show every required row.

Inspect the resulting SVG for text accuracy before delivery, then embed that
single absolute local path as the image. Do not also surface the JSON, a draft,
or a generated alternative.
