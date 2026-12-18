# Proposal

## Why

Dropping GitLab CI (see `archive/2026-12-18-add-github-ci`) also removed the only SAST and secret detection the project had. GitHub Actions now runs lint, tests, the image build and the browser tests, but nothing scans the code, the dependencies or the built image for security problems, and nothing keeps the pinned dependencies up to date. The repository is public, so GitHub's scanning features are free.

## What Changes

- Add CodeQL code scanning for the JavaScript/TypeScript and Python code (replaces GitLab SAST).
- Turn on GitHub secret scanning with push protection (replaces GitLab secret detection). This is a repository setting, not a workflow.
- Add Dependabot version updates for the npm projects (`frontend`, `e2e`), the Python project (`backend`, via `uv`), the Dockerfile and the GitHub Actions pins.
- Add a vulnerability scan of the built production image with Trivy, as a script `ci/scan-image.sh` called by the `build-image` job, and on a weekly schedule so new advisories show up without a push.
- Add optional Docker layer caching to the `ci/*.sh` scripts, switched on only in the workflow. It stays only if a measurement shows it is worth it.
- Document all of this in the README.

Nothing here changes how the app behaves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is tooling only, so the change sets `skip_specs: true`.

## Impact

- New: `.github/workflows/codeql.yml`, `.github/dependabot.yml`, `ci/scan-image.sh`, and a `.trivyignore` if an advisory has to be waived.
- Changed: `.github/workflows/ci.yml` (image scan step, weekly trigger, cache step), `ci/*.sh` (optional cache), `README.md`.
- Repository settings change (secret scanning, push protection). These are outward-facing, so they need the user's go-ahead.
- Dependabot will open pull requests, and a failing image scan can fail a build. The design limits both.
- Out of scope: deployment, release publishing, signing images, SBOMs, and any change to the app or its specs.
