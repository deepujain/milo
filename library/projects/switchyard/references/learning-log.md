# Switchyard learning log

## 2026-09-23: run git merge-tree with the true merge-base computed at run time

Sources: [#826](https://github.com/NVIDIA-NeMo/Switchyard/pull/826), the
2026-09-23 20:00Z and 21:05Z sweep receipts.

The 20:00Z receipt recorded #826's conflict as `.github/workflows/ci.yml` vs
the moved base. Re-running merge-tree with the true merge-base computed at run
time (`git merge-base upstream/main origin/fix/redact-upstream-error-server-logs`
= c6e5958a, the upstream commit the user merged at 7b6cca3f) against the live
upstream head 70f277e0 showed the single conflicted file is actually
`crates/switchyard-server/src/lib.rs` (a test hunk collision with upstream
#828's `anthropic_stream_error_uses_api_error_type` test).

Adopted rule: `git merge-tree $(git merge-base upstream/main <pr-head>)
upstream/main <pr-head>` - never a cached base revision. A stale base produces
phantom conflict attribution that the next run has to correct.

## 2026-09-23: an updatedAt bump with no new commits or comments can be a submitted review

Sources: [#826](https://github.com/NVIDIA-NeMo/Switchyard/pull/826), the
2026-09-23 19:00Z sweep receipt.

The 19:00Z receipt recorded #826's `updatedAt` bump to 2026-09-23T19:08:02Z as
"no new commits or comments (GitHub-side event on base move)". It was
afourniernv's CHANGES_REQUESTED review, submitted at exactly that timestamp.
A review submission moves `updatedAt` but appears in neither the commit list
nor the issue comments; the reviews API is the only source that shows it.

Adopted rule: whenever a PR's `updatedAt` moves with no new commits and no
new issue comments, check the reviews API for a newly submitted review before
concluding it was a GitHub-side or base-move event.

## 2026-09-23: read the latest sweep receipt before starting repair work

Sources: sweep receipts `sweep-receipt-2026-09-23-1708.md` / `-1800.md`
(classified #836 author-driven/observe-only), this run's repair push to #836
(commit ce95407a) made before those receipts were read.

The hourly receipts are the run-to-run handoff: they carry author-driven
classifications, observed-only PRs, and slot blockers that the task brief's
abbreviated previous-run context may omit. Read the newest receipt in
`~/workspace/goals/switchyard-pr-repair-and-replenish/hidden_files/` before
any repair push or review request, and treat a prior run's explicit
observe-only classification as binding unless the user himself has since acted
differently on that PR.

## 2026-09-23: cargo build environment on this host

Sources: this run's `cargo clippy` / `cargo test` on the #836 repair.

`/tmp` is a 512M tmpfs: a Rust workspace `target/` dir fills it mid-build
(`No space left on device`). Set `CARGO_TARGET_DIR` outside `/tmp` (a scratch
dir under `~/workspace/`, removed afterwards) for any cargo build. The pinned
Rust 1.96.1 toolchain is installed via rustup (`~/.rustup`, `~/.cargo/bin`)
but not on the default `PATH`; export `PATH="$HOME/.cargo/bin:$PATH"` first.
This supersedes the older note that Rust is not installed on this host.

## 2026-09-22: incremental review and duplicate screening

Authoritative sources: [.coderabbit.yaml](https://github.com/NVIDIA-NeMo/Switchyard/blob/107f79853395b89eea26620cad7ca63a80b13ea0/.coderabbit.yaml), [#807](https://github.com/NVIDIA-NeMo/Switchyard/pull/807), [#817](https://github.com/NVIDIA-NeMo/Switchyard/pull/817), [#818](https://github.com/NVIDIA-NeMo/Switchyard/pull/818).

Request a bounded manual CodeRabbit refresh after substantive head changes when
its last review is stale; automatic incremental review is disabled. Before new
work, check covering-PR ledgers and approved open PRs as well as issue numbers.
The two duplicate closures directly establish the missed-overlap failure.

## 2026-09-22: make overlap screening a publication gate

Sources: [author closure of #817](https://github.com/NVIDIA-NeMo/Switchyard/pull/817#issuecomment-5778852909),
[maintainer closure of #818](https://github.com/NVIDIA-NeMo/Switchyard/pull/818#issuecomment-5778075910),
[release hold on #627](https://github.com/NVIDIA-NeMo/Switchyard/pull/627#issuecomment-5762395014).
Classification: recurring pattern and explicit maintainer direction.

Observation: #817 duplicated #803 for issue #802; the author acknowledged
missing the covering-PR ledger. #818 duplicated #627 for issue #626; the
maintainer identified existing coverage of startup/dry-run validation, fallback
backends and forward_auth, and retained the approved implementation. #627 was
waiting on branch integration, CI and a release freeze. Both issues remained
open at this scan, so issue state alone would repeat the selection mistake.

Adopted rule: search all authors' work by issue and behavior, inspect overlapping
diffs and review state, and retain an explicit overlap receipt before coding and
again before publication. Pending integration or release does not free an issue
for a competing implementation. Coordinate any demonstrably uncovered scope.

Validation: replaying this gate rejects #802 because #803 covers canonical
conversation history, and #626 because #627 covers configured-header startup
validation. The closure evidence establishes duplicate selection, not a general
rejection of either bug or of external contributions. No speculative technical
defect is inferred from either closure.

## 2026-09-22: covering-PR checks must span open, merged, and recently closed PRs

Authoritative sources: [#817](https://github.com/NVIDIA-NeMo/Switchyard/pull/817),
[#818](https://github.com/NVIDIA-NeMo/Switchyard/pull/818),
[#826](https://github.com/NVIDIA-NeMo/Switchyard/pull/826),
[issue #615](https://github.com/NVIDIA-NeMo/Switchyard/issues/615).

#817 and #818 were opened against issues whose covering PRs were already in the
ledger (#803 for #802, #627 for #626) and closed as duplicates within hours of
opening - one by the user, one by the maintainer. The #826 screening proves the
full check works: ~24 issues cross-checked against open, merged, AND recently
closed PRs by keyword plus the issue's linked Development section, which caught
#698 (same area as open #807), #495 (contradicts approved #815), #819 (open
#821), #622 (open #623), #564 (merged #530), #496 (merged #463/#464), and #279
(#791 part 2). An issue is eligible only when no covering PR exists in any of
those three states; the issue ledger alone is not enough when it records
coverage without the PR's current state.

## 2026-09-22: upstream error codes are untrusted log content

Sources: [issue615](https://github.com/NVIDIA-NeMo/Switchyard/issues/615), [repair 7b6cca3f](https://github.com/NVIDIA-NeMo/Switchyard/commit/7b6cca3f022e4ac0f91d71f1ee071eb45fb24fb4).
Classification: verified regression repair.

Provider `error.code` is a free-form string, not an enum. Treat it like the provider message at log sinks: log fixed error kind and numeric HTTP status, while preserving complete code/message in the client response. The server regression with a secret-bearing code failed before the fix and passes afterward; focused server87 and workspace861 tests pass (1 ignored). The SSE path already uses the safe typed summary.
## 2026-09-22: OAuth token without workflow scope blocks workflow-crossing pushes

Sources: push rejections on #826's base integration (merge commit and rebase
variant), `POST /repos/{{you.github}}/Switchyard/merge-upstream` HTTP 422, all
refusing "an OAuth App to create or update workflow `.github/workflows/ci.yml`
without `workflow` scope"; SSH transport reset by the sandbox proxy.

An OAuth gh token without the `workflow` scope cannot push any ref update
whose tree changes a workflow file versus the ref's prior tree - not even a
rebased single commit that itself touches no workflow file, because the pushed
object set carries the upstream workflow change (#825's `ci.yml`). The
server-side `merge-upstream` API is blocked identically, and SSH is unavailable
in this sandbox. When a PR's base integration must cross an upstream
workflow-file change, do not retry pushes: record the exact blocker with the user
as owner (re-provision the classic PAT with `workflow` scope, or click "Update
branch" on the PR) and keep the locally resolved commit as the delivery
artifact.

## 2026-09-22: stand down when the author self-repairs a PR

Sources: [#826](https://github.com/NVIDIA-NeMo/Switchyard/pull/826) merge
commit 7b6cca3f, the user's 2026-09-23T04:45-04:53Z comment thread, CodeRabbit
invocation replies on that thread.

Observation: the 22:10Z run recorded #826's CONFLICTING state and a blocked
push (OAuth token without `workflow` scope) as a contributor-owned repair with
the user as owner. the user resolved it himself at 21:45 PDT with a DCO-signed,
SSH-verified merge of upstream main that kept both test functions
(`stream_client_error_warn_redacts_upstream_body` and upstream #828's
`anthropic_stream_error_uses_api_error_type`), then invoked CodeRabbit review
himself (bot confirmed the latest commit already reviewed).

Adopted rule: once the user takes an active repair step on a PR (push, merge,
comment, review invocation), Starfighter stops all work on that PR for the rest of
the run and subsequent runs treat it as author-driven: observe and verify only,
no comments, no pushes, no review requests, no duplicate refresh work. Do not
re-record a blocker the author has already cleared.

## 2026-09-23: validate redaction after response rendering

Source: [#826 maintainer review and repair](https://github.com/NVIDIA-NeMo/Switchyard/pull/826).
Classification: reproduced boundary regression.

For request-log redaction, exercise `render_error_response` followed by the
terminal `RequestLogContext` event for every supported wire format. Inspecting
only the extension returned by `upstream_error` misses `ApiError::into_response`
reconstructing that metadata from the client-visible provider message. Preserve
the sanitized logging extension through rendering while retaining client error
details. The terminal-event regression failed before the repair and passes for
Chat, Responses and Anthropic rendering afterward.

## 2026-09-28: normalize Responses replay after configured input replacement

Sources: [#857 review](https://github.com/NVIDIA-NeMo/Switchyard/pull/857#discussion_r4119117293), [repair 1f793065](https://github.com/NVIDIA-NeMo/Switchyard/commit/1f793065).
Classification: verified boundary regression and repair.

A target can remove `input` through `omit_body_fields` and supply another array
through `extra_body`. Applying a Responses replay policy before those steps
leaves replacement reasoning unnormalized. The HTTP-client regression saw two
reasoning items where `PreserveEncrypted` expected one before the ordering fix;
afterward both `PreserveEncrypted` and `Drop` pass. Apply replay normalization
after target omissions and defaults, and test the actual emitted HTTP body.
