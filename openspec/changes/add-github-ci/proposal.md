# Proposal

## Why

The repository is hosted on the FDA GitLab, which is the primary host, and is mirrored to GitHub. GitLab CI currently lints, tests and builds the image, but it does not run the browser tests (Chromium, Firefox and WebKit, including the accessibility and no-external-request checks). Nothing runs on the GitHub mirror. Two hand-written pipelines will drift apart unless they share their commands.

## What Changes

- Add a GitHub Actions workflow that runs the lint and unit tests, builds the production image, and runs the Playwright browser tests against the built app with fixture tools.
- Move the commands into small shell scripts under `ci/` that read the versions from `.env`. The GitLab and GitHub files only call them.
- Switch the existing GitLab jobs to those scripts. Their behavior stays the same.
- Add a Dockerfile target for the app with the fixture data, so the browser tests need no bind mounts. This works on a Docker-in-Docker runner, where bind mounts from the job do not reach the Docker daemon.
- Add a manual browser-test job to GitLab CI, so GitLab can run the same tests. It is not run automatically, because the FDA runner's Docker support is unknown.
- Document both pipelines in the README.

GitLab remains the primary host. Nothing here changes how the app behaves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is tooling only, so the change sets `skip_specs: true`.

## Impact

- New: `.github/workflows/ci.yml`, `ci/*.sh`.
- Changed: `.gitlab-ci.yml` (jobs call the scripts, plus one manual job), `Dockerfile` (one new target), `README.md`.
- Pipeline changes cannot be fully verified without pushing to the two hosts. Each host's run is a task that needs the user's go-ahead.
- Out of scope: dependency and container scanning, deployment, release or tag publishing, caching beyond what each host gives for free, and any mirror configuration between GitLab and GitHub.
