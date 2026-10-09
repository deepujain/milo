Lock each PR to its accepted outcome before repairing it, and keep it there until merge.

Find the lock, in this order: an explicit maintainer scope comment on the PR, the linked issue's acceptance criteria, then the PR description. Record it as one outcome sentence, an out-of-scope list, and a finite done list. If no lock exists and the PR has grown past its original intent, draft one for the user and continue only within the narrowest defensible outcome.

Classify every new finding against the lock before acting:
- In scope: a real defect in the locked outcome, a regression, a security or credential risk, or a broken recovery path. Fix it in this PR with regression coverage.
- Out of scope but valid: do not implement. Draft a one-line reply that names where it belongs (a later slice or a follow-up issue) for the user to post.
- Style, refactoring, or nitpicks: defer unless a maintainer requires them, and say so in the draft reply.

A finding that shows the locked outcome itself is wrong stays in scope however late it arrives. The lock filters new work, not real defects.

Never widen scope on your own judgement. Only a maintainer can change the lock; quote their direction when they do. Do not add files, features, refactors, or test reorganisation outside the done list.

Report the lock in every run: the outcome, the done items with their state on the current commit, and each new finding with its classification. Treat the PR as complete when the done list is satisfied on the current commit, not when reviewers stop commenting.
