# Proposal

## Why

The repository had a GitLab CI pipeline that linted, tested and built the image, but it did not run the browser tests (Chromium, Firefox and WebKit, including the accessibility and no-external-request checks). No GitLab runners are available to the project, so that pipeline cannot run. GitHub Actions is the only CI that can run.

## What Changes

- Add a GitHub Actions workflow that runs the lint and unit tests, builds the production image, and runs the Playwright browser tests against the built app with fixture tools.
- Move the commands into small shell scripts under `ci/` that read the versions from `.env`. The workflow only calls them, and developers can run the same steps locally.
- Add a Dockerfile target for the app with the fixture data, so the browser tests need no bind mounts and run the same on any Docker daemon.
- Remove `.gitlab-ci.yml` (and its SAST and secret-detection includes), since nothing can run it.
- Document the pipeline in the README.

Nothing here changes how the app behaves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is tooling only, so the change sets `skip_specs: true`.

## Impact

- New: `.github/workflows/ci.yml`, `ci/*.sh`.
- Changed: `Dockerfile` (new targets), `README.md`, `.dockerignore`.
- Removed: `.gitlab-ci.yml`. SAST and secret detection ran only there, so the project no longer has either check. Replacing them is a separate decision.
- Pipeline changes cannot be fully verified without pushing, so the GitHub run is a task that needs the user's go-ahead.
- Out of scope: dependency and container scanning, secret detection, deployment, release or tag publishing, and caching beyond what GitHub gives for free.
