# Proposal

## Why

A review of `archive/2026-12-18-enhance-github-ci` found two problems in the CI it added:

1. The weekly scheduled run and pushes to `main` share one concurrency group (`ci-CI-refs/heads/main`) with `cancel-in-progress: true`, so whichever starts second cancels the other. A merge on Monday morning can cancel that week's image rescan, or the push run shows as cancelled on the `main` commit.
2. Dependabot's `docker` entry can never open a pull request. Every `FROM` line names its image through a build argument (`node:${NODE_VERSION}-slim`) whose value lives in `.env`, which Dependabot cannot read. The README says the Dockerfile gets weekly updates, but it does not. The base images are also not pinned by digest, so the same tag can resolve to different images over time.

## What Changes

- Add the event name to the CI concurrency group, so a scheduled run and a push to the same branch no longer cancel each other. A newer push still replaces an older one on the same branch.
- Write every external base image as a literal tag plus `sha256` digest (for example `python:3.13.18-slim@sha256:…`) in `Dockerfile` and in `docker/dev/*.Dockerfile`, so builds are reproducible and Dependabot can update both tag and digest.
- Give the dev Playwright service in `compose.dev.yaml` a one-line `docker/dev/e2e.Dockerfile`, so its image is pinned and updated the same way.
- **BREAKING (development setup only):** remove `NODE_VERSION`, `PYTHON_VERSION` and `PLAYWRIGHT_VERSION` from `.env` and from the compose build arguments. The Dockerfiles become the source of those versions. `UV_VERSION` stays in `.env`. Existing dev images need a rebuild.
- Point Dependabot's `docker` entry at `/` and `/docker/dev`, grouped so one pull request updates an image everywhere it is used.
- Extend `ci/check-versions.sh`: every external `FROM` is digest-pinned, each image has one tag and digest across all Dockerfiles, and the Playwright image matches `@playwright/test`. Run it in the lint job as well as the browser-test job.
- Correct the README, the compose and `.env` comments and the Dependabot comment.

Nothing here changes how the app behaves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is tooling only, so the change sets `skip_specs: true`.

## Impact

- Changed: `.github/workflows/ci.yml`, `.github/dependabot.yml`, `Dockerfile`, `docker/dev/backend.Dockerfile`, `docker/dev/frontend.Dockerfile`, `docker/dev/workspace.Dockerfile`, `compose.yaml`, `compose.dev.yaml`, `.env`, `ci/check-versions.sh`, `ci/lint-test.sh`, `README.md`.
- New: `docker/dev/e2e.Dockerfile`.
- Developers rebuild their dev images once after pulling.
- No new third-party service: builds already pull from Docker Hub and `mcr.microsoft.com`, and Dependabot is already enabled.
- Out of scope: the uv version (installed with pip from `UV_VERSION`, still a manual bump), the Trivy digest in `ci/scan-image.sh`, and any change to the app, its tools or their specs.
