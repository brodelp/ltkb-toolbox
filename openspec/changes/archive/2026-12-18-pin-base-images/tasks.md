# Tasks

## 1. CI concurrency

- [x] 1.1 Add `${{ github.event_name }}` to the concurrency group in `.github/workflows/ci.yml` (D1) and correct the comment above it; verify with `actionlint` and that the group text for a `schedule` and a `push` run on `main` differs

## 2. Pinned base images

- [x] 2.1 Look up the index digest of `node:24.24.0-slim`, `python:3.13.18-slim` and `mcr.microsoft.com/playwright:v1.66.0-noble` with `docker buildx imagetools inspect`, and write each external `FROM` in `Dockerfile` and `docker/dev/*.Dockerfile` as `image:tag@sha256:<digest>` (D2); remove the version `ARG`s and the `check=skip` directive and update the header comments; verify that `docker build --check .` reports no warnings
- [x] 2.2 Add `docker/dev/e2e.Dockerfile` (D3) and build the `e2e` service in `compose.dev.yaml` from it; remove `NODE_VERSION`, `PYTHON_VERSION` and `PLAYWRIGHT_VERSION` from `.env` and from the build arguments in `compose.yaml` and `compose.dev.yaml`, and correct their comments; verify `docker compose config` and `docker compose -f compose.dev.yaml --profile e2e config` print no warning about unset variables, and `docker compose -f compose.dev.yaml --profile e2e build` succeeds
- [x] 2.3 Rewrite `ci/check-versions.sh` (D5) and call it from `ci/lint-test.sh`; verify it passes on the repository, and fails with a clear message on each of: a `FROM` without a digest, two different `node` pins, a Playwright image that does not match `e2e/package.json` (each tried on a scratch edit and reverted)
- [x] 2.4 Verify the whole build still works: `sh ci/lint-test.sh frontend`, `sh ci/lint-test.sh backend`, `sh ci/build-image.sh test`, `sh ci/scan-image.sh ltkb-toolbox:test` and `sh ci/e2e.sh` all pass

## 3. Dependabot and documentation

- [x] 3.1 Change the `docker` entry in `.github/dependabot.yml` to `directories: [/, /docker/dev]` with the `base-images` and `base-images-major` groups (D4) and correct the comment at the top; verify the YAML parses and each listed directory holds a Dockerfile
- [x] 3.2 Update the README: where versions are pinned (Dockerfiles for base images, `.env` for uv), what Dependabot updates, the remaining manual pins (uv, Trivy digest), the Playwright pull request pairing, what `ci/check-versions.sh` checks, and the one-time dev image rebuild; verify every command in the changed sections runs as written

## Workflow follow-up

- Open a pull request; CI must pass on it.
- After merging, check Insights > Dependency graph > Dependabot: the `docker` ecosystem lists `/` and `/docker/dev` without an error.
- Archive this change after review.
- Done 2026-12-18: PR #2 merged with CI and CodeQL passing on the push and pull request runs; the `main` run passed too. The first Dependabot run ("docker in /., /docker/dev") succeeded, found `node`, `python` and `playwright` in both directories, and opened one grouped pull request per group across all files: #3 (`base-images`: Python 3.13.18 → 3.15.3, Playwright image 1.66.0 → 1.66.1) and #4 (`base-images-major`: Node 24.24.0 → 26.15.0, CI passing). #3 fails `ci/check-versions.sh` because `@playwright/test` is still 1.66.0, the pairing case the design expected (Risks).
