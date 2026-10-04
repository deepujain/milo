# megatron-lm contribution queue policy

Target healthy open contributions: 5
Repository or contributor maximum: unknown
Configured by: user decision, pending live-policy confirmation
Refresh trigger: before every replenishment run and whenever repository policy changes

## 2026-09-29 draft exit correction

- #6813, #6811, #6807 and #6788 were repaired, pushed and left as drafts while
  the run waited for `copy-pr-bot` vetting. Megatron-LM runs that automation
  only after draft exit, so the wait could never end. The user marked all four
  ready for review. See the draft exit rules in `../SKILL.md`.

## Queue baseline (2026-08-31 bootstrap)

Past sweep state lives in [sweep history](../../../docs/sweep-history/megatron-lm.md). It is a record, not policy: read it only when a decision needs a specific earlier observation. Write new sweep state there, not here.
