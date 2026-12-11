# Lean review

A fix should be efficient and performant: the smallest change that solves the
problem well, doing no needless work when it runs. The Lean station checks that
before people spend time on a PR: it compares the PR with the minimal fix that
would close the same issue with the same tests and safety, and ranks it.

## When it runs

- Once per PR head, on the contributor's own open PRs.
- Where the PR waits on people (a maintainer's approval, reviewers), it runs during
  that wait, so the review costs no time on the critical path.
- In a core project, where the contributor account is the maintainer and nothing
  waits, it runs once every check passes and before the PR is marked ready for
  review. Warp Speed holds draft exit until the rank is Lean or Fit.

## How to rank

1. Read the linked issue, the PR description and the diff at the exact head.
2. Sketch the minimal fix: the fewest production lines that solve the issue with
   the same behavior, error handling and safety, plus the fewest tests that prove
   it (one regression test per reported case, at the lowest layer that shows it).
   Count its production and test lines. Do not write it to disk.
3. Count the PR's production and test lines the same way: added plus changed,
   without generated files, lockfiles or docs a policy requires.
4. Rank:
   - **Lean**: at most about 1.3 times the minimal fix, and no red flag.
   - **Fit**: up to about 2 times, with only minor red flags.
   - **Bloated**: over 2 times, or any serious red flag.

## Red flags

Serious, each makes the PR Bloated:

- The same logic written twice, or a new helper that duplicates one the codebase has.
- Code in the product that exists only for tests (a test-only hook, flag or branch).
- Unrelated changes: refactors, renames, formatting or fixes outside the issue.
- More than one issue's worth of change.
- Blocking or repeated expensive work added to a hot path.

Minor:

- Hand-written code where the standard library, a derive or an existing utility
  does the same.
- Needless runtime work off the hot path: extra copies, allocations, lookups,
  passes or I/O the minimal fix does not need.
- Tests that repeat each other or assert the same behavior at several layers.
- Defensive checks for states the types or callers already rule out.
- Comments that restate the code.

## Output

The review run changes nothing. It ends with one fenced `warpspeed-lean` JSON block:

```json
{"head":"40-character head SHA","rank":"lean|fit|bloated","prod":{"actual":0,"minimal":0},"tests":{"actual":0,"minimal":0},"flags":[{"kind":"duplicate|test-hook|unrelated|scope|hot-path|hand-rolled|redundant-test|defensive|comment","serious":true,"where":"file:line","detail":"one line"}],"trims":[{"where":"file:line or file:start-end","change":"the exact change that removes the excess","saves":0}],"minimal":"two or three sentences describing the minimal fix","reason":"one plain sentence"}
```

Every trim names a place and a concrete change, never a general wish such as
"simplify". A trim never drops behavior, error handling, safety or a test that
proves the fix.

## Bloated: the slim-down round

A Bloated rank starts one repair round on the PR (a Goal) whose input is this
review: the rank, the flags and every trim. The round applies the trims that hold
up, keeps behavior and the proving tests, runs the PR's checks and pushes. The new
head is ranked again. After two slim-down rounds that still end Bloated, Warp Speed
stops and asks the user, who may split the PR or accept it.
