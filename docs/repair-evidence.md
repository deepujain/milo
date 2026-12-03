# Repair evidence and next action

GitHub review status and the owner of the next action are separate. Starfighter never dismisses a review or resolves a thread to change the display.

A trusted local repair assessment may be saved in `.starfighter/repair-receipts/<owner>_<repo>-<number>.json` (lowercase, non-alphanumeric characters other than hyphens replaced with underscores). With `STARFIGHTER_DATA_DIR`, use that directory's `repair-receipts` subdirectory. Receipts are local run state, not remotely supplied PR content.

Receipt fields:
- `repo`, `number`, `head`: exact published PR head.
- `allFindingsAddressed: true`: recorded only after inspecting and validating every finding, including review-body findings.
- `proof`: paths to retained repair/test evidence.
- `feedback`: every non-author review and inline comment, with `id` and `digest` from `feedbackDigest` in `lib/review-evidence.js`.
- `replies`: verified author responses, with `id`, `parent` comment ID, and `digest`. Responses must follow the latest changes-requested review.
- `verifiedAt`: assessment timestamp.

The assessment is not inferred from a reply, a newer commit, or green CI. Refreshing evidence reads live reviews and inline comments, verifies the complete feedback snapshot and response chronology, and requires the exact same head. Changed/new feedback restores Repair; missing evidence leaves the action uncertain. Failed CI retains its own repair recommendation. An addressed review remains Changes requested, with “Fixes pushed; awaiting maintainer re-review” as the next action.

Creating receipts is an explicit repair-assessment step; arbitrary agent output is not automatically promoted to verified evidence. Existing runs without receipts cannot be classified as addressed.
