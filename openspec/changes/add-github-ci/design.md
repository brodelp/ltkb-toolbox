# Design

## Context

See proposal.md for why. Today `.gitlab-ci.yml` builds the `frontend-check` and `backend-check` targets and the image, passing the pins in `.env` as build arguments with an inline `sed` line. The browser tests (78 across three browsers) run locally against the dev `built` service, and were also checked against a production image built with `VITE_MODE=e2e`. That image gets its fixture data from a bind mount of `e2e/data`.

GitHub-hosted runners have Docker, Compose and a normal bind-mount setup. A GitLab Docker-in-Docker job does not: the daemon runs in a separate container, so `-v "$PWD:..."` mounts a path the daemon cannot see.

## Goals / Non-Goals

**Goals**
- One definition of each CI step, used by both hosts.
- The same pinned versions in CI as in development and production.
- Browser tests that run without bind mounts, so they work on both hosts.

**Non-Goals**
- Replacing either host's own features (GitLab SAST and secret detection stay as they are).
- Caching tuned beyond the Docker build cache each host gives for free.
- Deployment, publishing, or mirror setup.

## Decisions

### D1. Steps live in `ci/*.sh`; the host files only call them

Scripts: `ci/lint-test.sh` (builds both check targets), `ci/build-image.sh <version>` and `ci/e2e.sh`. Each is POSIX `sh`, runs from the repo root, and starts with a shared `ci/env.sh` that turns `.env` into `--build-arg` flags (this replaces the inline `sed` line in GitLab CI). Both hosts then differ only in how they start Docker and name the version.

*Alternatives:* duplicate the commands in each YAML file (they drift); a task runner such as `make` (one more tool for a few commands); GitLab CI includes or reusable GitHub workflows (do not cross hosts).

### D2. Browser tests need no bind mounts

Add a Dockerfile target `e2e-app` that extends `runtime` and copies `e2e/data` to `/data`. Add a target `e2e-tests` on the Playwright image (`mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble`) that copies `e2e/` and runs `npm ci`. `ci/e2e.sh` then:

1. builds `e2e-app` with `VITE_MODE=e2e` and `e2e-tests`;
2. creates a Docker network and starts the app container on it, with the same hardening as `compose.yaml` (read-only filesystem, all capabilities dropped);
3. waits for `/api/health`;
4. runs the tests container with `BASE_URL` pointing at the app, `--ipc=host` or a 1 GB `--shm-size`, and `--init`;
5. removes the containers and the network, and exits with the test result.

This exercises the same production serving path and content policy as the real image. It does not use `compose.dev.yaml`, which is for development and relies on bind mounts and named volumes.

*Alternative:* run the dev compose stack in CI. Rejected: it depends on bind mounts and the nested-volume setup that caused the dev quirks, and it tests the dev server path instead of the image.

### D3. Triggers and runners

GitHub: run on pushes to any branch, on pull requests, and by hand (`workflow_dispatch`), on `ubuntu-latest`, with read-only `contents` permission and no secrets. GitLab: lint and build jobs keep running on every pipeline. The new browser-test job there is `when: manual` until the FDA runner is confirmed to support Docker-in-Docker with enough memory.

### D4. Pin actions by commit

Only two actions are used, both published by GitHub: `actions/checkout` and `actions/upload-artifact` (to keep the browser-test results when they fail). Each is pinned to a full commit SHA with its version in a comment. Everything else is a `run:` step calling `ci/*.sh`. Checkout does not keep the token (`persist-credentials: false`). GitLab keeps its `docker:27` images, which are already pinned by tag.

### D5. Failure output

`ci/e2e.sh` prints the app container's logs when the health wait or the tests fail, and copies Playwright's `test-results` out of the tests container so each host can upload it as an artifact on failure.

## Risks / Trade-offs

- **Pipelines cannot be verified without pushing to each host** → local checks run the scripts and parse both YAML files; the first real runs are explicit tasks that wait for the user's approval to push.
- **FDA runner may not allow Docker-in-Docker or enough shared memory** → the GitLab browser-test job is manual, and `ci/e2e.sh` uses only plain `docker` commands, so it works on any Docker daemon.
- **The mirror may lag or fail** → GitHub results are a second opinion; GitLab stays the source of truth and the required gate.
- **The two hosts' Docker versions differ** → both use plain `docker build` and `docker run`; GitLab pins `docker:27`.
- **A browser test times out on a slow runner** → Playwright retries once in CI (`CI=1` is set by `ci/e2e.sh`) and reports a test that passes on retry as flaky, so it stays visible.
- **Playwright image or version drift** → `PLAYWRIGHT_VERSION` in `.env` feeds both the Dockerfile target and `e2e/package.json`; a script check fails if the two disagree.

## Open Questions

- Does the FDA GitLab runner support Docker-in-Docker with at least 2 GB of memory? This only decides whether the manual job can become automatic.
