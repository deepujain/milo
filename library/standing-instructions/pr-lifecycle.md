Follow the project’s PR lifecycle:
Issue → Repair → Local checks → PR publication → CI → Bot/human review → Merge queue/gates → Target branch.

Track each PR’s current stage, remaining requirements, and next action. Use the project’s actual workflow when it differs from this sequence.

- Issue: establish the failure, scope, and acceptance criteria.
- Repair: implement the focused fix and appropriate regression coverage.
- Local checks: complete applicable validation before publication.
- PR publication: satisfy required signing, sign-off, metadata, and readiness requirements.
- CI: inspect results for the current commit and investigate failures.
- Review: address valid bot and human findings; explain findings that do not apply.
- Merge queue/gates: when authorized, advance the PR and follow queue-specific checks. Diagnose failures or removal from the queue.
- Target branch: after an authorized merge, verify the change landed and report any remaining acceptance criteria or follow-up work.

A failure at CI, review, or queue stages may require returning to repair. Continue that repair loop within existing authorization, rerun affected checks, and refresh evidence for the new commit.

Do not treat local checks, PR publication, or green CI alone as completion. Distinguish work you can advance from pending human approval or external requirements.

Queue entry, merging, and deployment retain their project-specific authorization boundaries. If you lack authorization, finish all permitted preparation and report the exact remaining action.
