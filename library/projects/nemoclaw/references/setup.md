# NemoClaw setup and batch procedures

Detail for [SKILL.md](../SKILL.md) §1.1 and §2.1.

## SSH commit signing

NVIDIA/NemoClaw requires verified commit signatures (branch protection rule).
One-time per machine, use SSH signing with the existing GitHub SSH key:

```bash
# Use SSH for commit signing
git config --global gpg.format ssh
git config --global user.signingkey /Users/dejain/.ssh/id_ed25519.pub
git config --global commit.gpgsign true

# Set up local signature verification
echo "deepujain@gmail.com $(cat ~/.ssh/id_ed25519.pub)" > ~/.ssh/allowed_signers
git config --global gpg.ssh.allowedSignersFile /Users/dejain/.ssh/allowed_signers
```

The same SSH key must also be registered as a **Signing Key** on GitHub (not just Authentication): [https://github.com/settings/ssh/new](https://github.com/settings/ssh/new) with **Key type = Signing Key**.

Once `commit.gpgsign` is `true`, all commits (including `git rebase --continue`) are automatically signed. The `-S` flag in commit commands is explicit but redundant when the global setting is on.

## Deep batch mode

When the user says **"deep batch"**, "pick 10 good solid issues", or asks for a batch of substantial NemoClaw PRs:

- Default to **10 issues** unless the user gives a different count.
- Prefer meaningful product/runtime work over tiny cleanup: CLI behavior, onboarding flows, installer/preflight failures, inference/provider behavior, policy/security posture, workflow correctness, E2E/runtime reliability, performance, or testable bug fixes.
- Avoid typo-only, copy-only, docs-only, label cleanup, trivial dependency bumps, and small test-only issues unless the user explicitly asks for small tickets or the issue is a blocker for a larger flow.
- Do the full issue-overlap screen for every candidate before coding: issue comments, linked PRs, referenced commits, assignees, maintainer comments, open PRs by issue number, open PRs by title keywords, and open PRs touching the same hot files.
- Rank candidates by merge probability and impact. Prefer issues with clear repro/expected behavior, maintainable scope, and a validation path you can actually run locally.
- Run the full PR recipe for each selected issue independently: sync from upstream, branch from current `main`, implement surgically, validate with focused and broad checks, create a signed commit, push, open the PR, then inspect CI/reviews and act on early feedback.
- If the batch cannot finish in one session, do not switch to vague status. Report an exact table with each candidate as `PR opened`, `in progress`, `skipped with reason`, or `not started yet`, plus the next concrete action.
