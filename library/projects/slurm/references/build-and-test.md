# Slurm Docker build and test

Read this when `build-and-test-docker.sh` is missing, fails in a way that needs
the inline command, or you need to explain what the Docker run does.

## Why Docker

- Slurm does **not** build on macOS (Linux-only types and code paths such as
  `cpu_set_t` and Linux-only headers).
- A consistent Linux environment with all dependencies avoids "works on my
  machine" and ensures the patch builds and tests pass before submission.

## Who runs Docker and when

- **The agent** runs the Docker build-and-test (script or inline command below)
  **once** after implementing the fix, to verify the patch compiles and tests
  pass before giving the user the **git** commands (commit, format-patch). The
  **user does not need to run Docker** unless they want to verify locally.
- **The user** only runs **git** (sync, branch, add, commit, format-patch) as
  given by the agent. Do not ask the user to run multiple Docker commands or to
  "discover" build steps; the agent runs Docker, then provides the git/submit
  steps.

## What the Docker commands do (reference, do not rediscover)

Use **only** the script or the inline command in this file. Do not invent new
Docker invocations.

| Step | What happens |
|------|----------------|
| `docker run --rm` | Start a temporary container; remove it when done (`--rm`). |
| `-v "$(pwd):/src:ro"` | Mount the current directory (slurm repo) into the container at `/src` read-only, so the container sees your code without modifying your repo. |
| `-w /build` | Working directory inside the container is `/build` (writable). |
| `ubuntu:22.04` | Use Ubuntu 22.04 image (Linux). First run may download it; needs network. |
| `bash -c '...'` | Run the quoted script inside the container. |
| Inside the script | `apt-get update && apt-get install -y ...` installs build deps and **check** (so unit tests run). `cp -a /src /build/slurm` copies the repo into writable `/build/slurm` (configure and make write there, not into your mount). `./configure --with-munge=no` configures Slurm (no munge for simplicity). `make -j4` builds. `make check` runs tests. Exit 0 means success. |

**Prerequisites:** Docker installed and running; network access (to pull
`ubuntu:22.04` and run `apt-get`). First run can take several minutes (pull
image + install packages); later runs are faster if the image is cached.

**What you see:** Build log and test summary; at the end either "Build and test
finished successfully" (script) or the shell exiting 0. Any compiler or test
failure will cause a non-zero exit.

## Dependencies (inside the container)

On **Ubuntu 22.04** (or similar), install before `./configure`. Include
**check** so unit tests run:

```bash
apt-get update -qq && apt-get install -y -qq \
  build-essential autoconf automake libtool m4 python3 check \
  libmunge-dev libjson-c-dev libhttp-parser-dev libjwt-dev libhwloc-dev \
  libyaml-dev libcurl4-openssl-dev libssl-dev libpam0g-dev \
  libreadline-dev libncurses-dev libpq-dev
```

- **check** is required for `make check` to build and run unit tests (e.g.
  xstring-test). Without it, only a subset of tests runs.
- To build **without** munge (optional): use `./configure --with-munge=no`.
  Otherwise ensure munge is installed (`libmunge-dev`).

## Option A: script in repo (preferred)

The script is at `slurm/build-and-test-docker.sh` in the slurm repo root
(`/Users/dejain/nvidia/oss/slurm/`): it mounts the repo read-only, copies it
into the container, installs deps (including **check**), runs
`./configure --with-munge=no`, `make -j4`, and `make check`. Requires Docker
and network.

## Option B: inline Docker command

If the script is missing or the agent needs to run it explicitly (same
behaviour as the script):

```bash
cd /Users/dejain/nvidia/oss/slurm
docker run --rm \
  -v "$(pwd):/src:ro" -w /build ubuntu:22.04 bash -c '
set -e
apt-get update -qq && apt-get install -y -qq \
  build-essential autoconf automake libtool m4 python3 check \
  libmunge-dev libjson-c-dev libhttp-parser-dev libjwt-dev libhwloc-dev \
  libyaml-dev libcurl4-openssl-dev libssl-dev libpam0g-dev \
  libreadline-dev libncurses-dev libpq-dev
cp -a /src /build/slurm && cd /build/slurm
./configure --with-munge=no --prefix=/tmp/slurm-install
make -j4
make check
'
```

- **Configure:** `./configure --with-munge=no --prefix=/tmp/slurm-install` (or
  with munge if available).
- **Build:** `make -j4`.
- **Test:** `make check`.

## Unit test details

- **Where:** `testsuite/slurm_unit/` (e.g.
  `testsuite/slurm_unit/common/xstring-test.c` for `src/common/xstring.c`).
- **Framework:** Check (https://libcheck.github.io/). Configure requires
  **check >= 0.9.8** (Ubuntu/Debian package **check**). Tests are built and run
  only when Check is installed.
- **Pattern:** In the existing `*-test.c` file, use `START_TEST(test_name)` /
  `END_TEST`, `tcase_add_test(tc_core, test_name)`, and `ck_assert_msg(...)` for
  assertions. See `testsuite/slurm_unit/common/xstring-test.c` for the style.
