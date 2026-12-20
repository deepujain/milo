# Execution guardrails

These rules apply to every code change in every project. A project adapter adds
only its deltas, such as a branch, artifact or communication rule that differs
from this list. Where an adapter or upstream project skill is stricter, it wins.

- **Think before coding.** Do not silently assume issue scope, reviewer intent,
  or the right fix direction. If the issue or tracker comments, PR comments,
  linked work, docs, or overlapping open PRs point in different directions,
  stop and resolve that ambiguity before editing code.
- **Simplicity first.** Ship the smallest change that fixes the reported
  problem. Do not add new knobs, abstractions, cleanup refactors, or speculative
  edge-case handling unless the issue or a reviewer explicitly calls for them.
- **Surgical changes.** Touch only the files and lines that trace directly to
  the issue, failing check, or requested review follow-up. Clean up only fallout
  caused by your change; do not restyle or "improve" unrelated nearby code.
- **Goal-driven execution.** Work in a tight verify loop: identify the concrete
  failure, implement the smallest fix, run the narrowest relevant validation
  first, then widen to the checks the project requires. For open PR work:
  inspect comments, checks and conflicts, then fix, update the base when
  permitted, rerun focused validation, push, and re-read checks and reviews.
  Public PR communication follows the project's receipt rules; it is not a work
  log.
- **Make human intervention exceptional.** Keep working until the branch is
  merge-ready or blocked by permissions, unavailable logs or credentials,
  maintainer design direction, or a local environment limitation that cannot be
  worked around safely.
- **Parallelize by PR when it helps.** When a sweep covers several open PRs and
  parallel work would reduce latency, split work by PR so each agent owns one
  branch, comment and CI loop.
- **Clean up after every test run.** A run's only durable outputs are the PR
  comment and its evidence images. When a test, validation, E2E, proof or repair
  run finishes, pass or fail, save those first, then delete everything else the
  run created: the Docker images and containers it built or pulled, its volumes,
  `docker builder prune -f`, temporary checkouts and `*.tmp`, `-before`,
  `-base`, `-proof` or round-numbered copies, and run-local `node_modules`,
  virtualenvs and caches. When Docker runs in Colima, finish with
  `colima ssh -- sudo fstrim -a`; its disk lives on the internal drive and does
  not shrink on its own. Remove only what this run created: never run a global
  `docker system prune`, and never delete an image, container or checkout that
  another active run is using, the project's main checkout, or the latest
  deployable image of a product being deployed. Pass the run's own paths,
  containers, images and volumes to `scripts/cleanup-run.sh`, which removes only
  those and then trims Colima, and record its result as the receipt's `Cleanup:`
  line. A run is not done until that line is written.
- **One checkout per PR.** Reuse the PR's main checkout for every round. Never
  create base, before, deps, proof, `-N` or round copies of it on the internal
  drive. When a baseline is truly needed, add a `git worktree` under
  `/Volumes/TimeMachine/Milo` and remove it in the same run. When a PR is
  merged or closed, delete its checkouts, worktrees and images.
- **Keep 50 GB free on the internal drive.** Check `df -g /` before starting a
  run. Below 50 GB free, start nothing new: clean up finished runs first, and
  report the shortfall if cleanup cannot restore the floor.
- **Keep local validation small on external projects.** On any project outside
  NVIDIA and NemoClaw, never run the full local pre-push, lint, typecheck or
  build suites on the user's Mac (for example Airflow Breeze or
  `prek --stage pre-push`, a full `mypy`, or a monorepo `turbo` build). Run only
  the narrowest checks for the changed files and rely on upstream CI for the
  rest. Start every local command through `scripts/run-bounded.sh`, which runs it
  at low priority under a hard limit of at most 30 minutes, and on a timeout
  stop that command and its children. Never raise the limit or retry in the
  same run. In a new recovery run, retry a mandatory presubmit once only if
  project and runner rules allow it, the cause has changed and a focused
  check has verified the fix.
  Preserve the candidate and continue with a distinct focused check or
  authorized CI where project rules permit. If a mandatory gate still lacks
  evidence, report the exact blocker and keep the candidate unpublished.
- **Milo enforces these during a run.** Each run has a manifest of what
  it created (`$MILO_MANIFEST`), and Milo closes it on every exit
  path: pass, fail, timeout or cancel. After a crash, the next startup sweep
  closes it. The `docker`, `git` and heavy tool commands on the run's PATH are
  wrappers:
  - Docker objects are labelled `milo.run=<run>` and recorded.
  - Internal checkouts must be managed by Milo. Tests may use `git clone
    --no-local` from a disposable bare repository to a new sibling directory
    inside a temporary folder under the run's `$TMPDIR`.
  - Installs and builds are skipped below the 50 GB floor (exit 75).
  - Heavy commands run through `run-bounded.sh` under the run's limit, and one
    that hits it (exit 124) stops only that command. The agent can continue.

  When a wrapper refuses something, report it; do not work around it. Below
  20 GB free, Milo stops heavy steps in flight. An hourly low-priority
  sweep removes leftovers of dead runs, checkouts and images of merged or closed
  PRs, orphaned worktrees, scratch older than 7 days and logs older than 14
  days. It never touches links into the external drive, open PRs' checkouts,
  running containers, folders a live process works in, or another run's
  entries.
