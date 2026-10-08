Follow the project’s PR lifecycle:
Issue → Repair → Local checks → PR publication → CI → Bot/human review → Merge queue/gates → Target branch.

Track each PR’s current stage, remaining requirements, and next action. Use the project’s actual workflow when it differs from this sequence.

- Issue: establish the failure, scope, and acceptance criteria.
- Repair: implement the focused fix and appropriate regression coverage.
- Local checks: complete applicable validation before publication.
- PR publication: satisfy required signing, sign-off, metadata, and readiness requirements.
- CI: inspect results for the current commit and investigate failures.
- CI approval: verify the exact run and authenticated account's permissions before escalating. Approve eligible routine CI within the run's existing authority through the supported mechanism, then read back its state. This does not authorize an approving code review, a waived gate, merging, deployment, or live-provider testing. Reconcile an approval error against current state before retrying or declaring a blocker.
- Review: address valid bot and human findings; explain findings that do not apply.
- Merge queue/gates: when authorized, advance the PR and follow queue-specific checks. Diagnose failures or removal from the queue.
- Target branch: after an authorized merge, verify the change landed and report any remaining acceptance criteria or follow-up work.

A failure at CI, review, or queue stages may require returning to repair. Continue that repair loop within existing authorization, rerun affected checks, and refresh evidence for the new commit.

Do not treat local checks, PR publication, or green CI alone as completion. Distinguish work you can advance from pending human approval or external requirements.

Keep the current commit stable while required checks run. A behind count alone is not a reason to merge the target branch; inspect actual conflicts, dependencies and effective up-to-date requirements. New commits need fresh applicable checks, while previous passes remain historical evidence. Verify whether a review finding is fixed separately from its outstanding human review status.

Before marking a goal blocked, check available permissions and every agreed workstream for a useful authorized action, and follow the goal service's blocked-audit rules. Report saved goal, agent and hosted CI states separately. Status and diagnosis requests do not change execution state; existing work continues under its previous instructions.

Queue entry, merging, and deployment retain their project-specific authorization boundaries. If you lack authorization, finish all permitted preparation and report the exact remaining action.
