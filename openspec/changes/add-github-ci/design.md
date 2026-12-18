# Design

## Context

See proposal.md for why. The project first had a `.gitlab-ci.yml` that built the `frontend-check` and `backend-check` targets and the image, passing the pins in `.env` as build arguments with an inline `sed` line. No GitLab runners are available, so that file was removed and GitHub Actions is the only CI. The browser tests (78 across three browsers) run locally against the dev `built` service, and were also checked against a production image built with `VITE_MODE=e2e`. That image gets its fixture data from a bind mount of `e2e/data`.

## Goals / Non-Goals

**Goals**
- One definition of each CI step, usable from CI and locally.
- The same pinned versions in CI as in development and production.
- Browser tests that run without bind mounts, so they work on any Docker daemon, including a Docker-in-Docker one if CI ever moves.

**Non-Goals**
- SAST and secret detection. They ran only in GitLab and are now gone; replacing them is a separate change.
- Caching tuned beyond the Docker build cache GitHub gives for free.
- Deployment, publishing, or mirror setup.

## Decisions

### D1. Steps live in `ci/*.sh`; the workflow only calls them

Scripts: `ci/lint-test.sh` (builds both check targets), `ci/build-image.sh <version>` and `ci/e2e.sh`. Each is POSIX `sh`, runs from the repo root, and starts with a shared `ci/env.sh` that turns `.env` into `--build-arg` flags (this replaced the inline `sed` line from the old GitLab CI). The workflow only decides how to name the version.

*Alternatives:* put the commands in the workflow YAML (cannot be run locally, and ties the steps to one host); a task runner such as `make` (one more tool for a few commands).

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

Run on pushes to any branch, on pull requests, and by hand (`workflow_dispatch`), on `ubuntu-latest`, with read-only `contents` permission and no secrets.

### D4. Pin actions by commit

Only two actions are used, both published by GitHub: `actions/checkout` and `actions/upload-artifact` (to keep the browser-test results when they fail). Each is pinned to a full commit SHA with its version in a comment. Everything else is a `run:` step calling `ci/*.sh`. Checkout does not keep the token (`persist-credentials: false`).

### D5. Failure output

`ci/e2e.sh` prints the app container's logs when the health wait or the tests fail, and copies Playwright's `test-results` out of the tests container so the workflow can upload it as an artifact on failure.

## Risks / Trade-offs

- **The pipeline cannot be verified without pushing** → local checks run the scripts and parse the YAML; the first real run is an explicit task that waits for the user's approval to push (done, run 50101754472).
- **No SAST or secret detection** → they were GitLab-only and are gone. Accepted for now; GitHub offers its own (code scanning, secret scanning) if wanted, as a separate change.
- **Single host** → the scripts use only plain `docker build` and `docker run`, so moving to another CI host later means writing one new YAML file.
- **A browser test times out on a slow runner** → Playwright retries once in CI (`CI=1` is set by `ci/e2e.sh`) and reports a test that passes on retry as flaky, so it stays visible.
- **Playwright image or version drift** → `PLAYWRIGHT_VERSION` in `.env` feeds both the Dockerfile target and `e2e/package.json`; a script check fails if the two disagree.

## Open Questions

None.
