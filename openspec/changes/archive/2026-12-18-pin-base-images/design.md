# Design

## Context

See proposal.md for why. `.env` holds `NODE_VERSION`, `PYTHON_VERSION`, `UV_VERSION` and `PLAYWRIGHT_VERSION`. Docker Compose reads it for `compose.yaml` and `compose.dev.yaml`, and `ci/env.sh` turns it into `--build-arg` flags for the `ci/*.sh` scripts. The base images appear in eight `FROM` lines across `Dockerfile` (node, python twice, playwright) and `docker/dev/*.Dockerfile` (node twice, python twice), plus the `image:` of the `e2e` service in `compose.dev.yaml`. `ci/check-versions.sh` already checks that `PLAYWRIGHT_VERSION` matches `@playwright/test` in `e2e/package.json`; only `ci/e2e.sh` calls it.

This change touches build and CI tooling only. No tool's route, data declaration or state changes, so every tool stays standalone.

## Goals / Non-Goals

**Goals:**
- Scheduled and push runs of CI never cancel each other.
- Every external base image is pinned by tag and digest, and Dependabot keeps it current.
- A mismatch between files (two versions of one image, a missing digest, Playwright image and package out of step) fails CI with a clear message.

**Non-Goals:**
- Moving uv to its official image (`COPY --from=ghcr.io/astral-sh/uv`) so Dependabot can track it. Possible later, see Open Questions.
- Tracking the Trivy digest in `ci/scan-image.sh`.

## Decisions

### D1. Event name in the concurrency group

The group becomes `ci-${{ github.workflow }}-${{ github.event_name }}-${{ github.ref }}`, with `cancel-in-progress: true` kept. Pushes to one branch still replace each other, and pull request runs still replace each other, but a `schedule` run and a `push` run are in different groups.

*Alternative:* `cancel-in-progress: ${{ github.event_name != 'schedule' }}`. Rejected: the scheduled run would no longer be cancelled, but a push could still be cancelled by it. Each run would also wait on the other.

### D2. Literal tag and digest in each `FROM`

Each external `FROM` reads `image:tag@sha256:<index digest>`, for example `python:3.13.18-slim@sha256:168d3a5d…`. The digest is the multi-platform index digest from `docker buildx imagetools inspect`, so dev machines on arm64 still get the right image. The tag stays for people to read, and Dependabot uses it to find newer versions. Dependabot updates the tag and digest together, and the digest alone when a tag is pushed again. The `ARG NODE_VERSION`, `PYTHON_VERSION` and `PLAYWRIGHT_VERSION` lines, their compose build arguments and the `# check=skip=InvalidDefaultArgInFrom` directive go away. `.env` keeps `UV_VERSION`, which is still a build argument, and `ci/env.sh` needs no change.

*Alternative:* keep `.env` as the only source and drop the Dependabot `docker` entry. Rejected by the user: no digest pins and no update pull requests.
*Alternative:* Renovate with a regex manager that reads `.env`. Rejected: it is a third-party app that needs approval, and digests in `.env` would still need a second variable per image.

The cost is that one version now appears in several files. D4 and D5 keep them in step.

### D3. A Dockerfile for the dev Playwright service

`compose.dev.yaml`'s `e2e` service builds `docker/dev/e2e.Dockerfile`, which is a single `FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:…`. All base images then live in Dockerfiles, which one Dependabot ecosystem (`docker`) covers.

*Alternative:* pin the `image:` in compose and add Dependabot's `docker-compose` ecosystem. Rejected: a second ecosystem cannot share a group with `docker`, so the Playwright image in `Dockerfile` and in compose would arrive in separate pull requests and fail D5 until combined by hand.

### D4. Dependabot `docker` over both directories, grouped

```yaml
- package-ecosystem: docker
  directories: [/, /docker/dev]
  groups:
    base-images:        { patterns: ["*"], update-types: [minor, patch] }
    base-images-major:  { patterns: ["*"], update-types: [major] }
```

With `directories`, a group's updates for all listed directories arrive in one pull request, so `node` is bumped in `Dockerfile`, `frontend.Dockerfile` and `workspace.Dockerfile` together. Majors get their own pull request, as in the other ecosystems. Dependabot's docker manager reads files whose names contain `Dockerfile`, which includes `*.Dockerfile`.

### D5. `ci/check-versions.sh` checks every `FROM`

The script reads every `FROM` line in `Dockerfile` and `docker/dev/*.Dockerfile` and skips those that name an earlier stage. It fails when:
- an external image has no `@sha256:` digest of 64 hex characters;
- one image name appears with two different `tag@digest` values;
- the Playwright image's tag is not `v<@playwright/test version>-noble`.

Each failure prints the file, the line and what to change. It stays POSIX `sh`, as the other scripts are. `ci/lint-test.sh` calls it as well as `ci/e2e.sh`, so a mismatch fails within seconds in the lint jobs.

## Risks / Trade-offs

- **Dependabot bumps `@playwright/test` (npm) and the Playwright image (docker) in separate pull requests** → D5 fails each one alone. Whoever merges adds the matching change to one of them; the README says so.
- **The minor-and-patch group can carry a Python minor (3.13 → 3.14) next to routine patches** → CI runs the full suite on the pull request. If the new minor is not wanted yet, `@dependabot ignore python minor version` on the pull request leaves the rest to go ahead.
- **Dependabot only runs on `main`, so D4 cannot be tested on the branch** → after merging, check Insights > Dependency graph > Dependabot for both directories and the files it found.
- **Developers with dev images built from the old `.env`** → the compose build arguments disappear, so `docker compose -f compose.dev.yaml build` uses the pinned images. The README asks for one rebuild.

## Migration Plan

Merge, then run `docker compose -f compose.dev.yaml build` once. Rollback is a revert of the merge commit; it restores the `.env` variables too.

## Open Questions

- Install uv from `ghcr.io/astral-sh/uv:<version>@sha256:…` with `COPY --from`, so Dependabot tracks it and `UV_VERSION` can leave `.env`. This does not change anything in this change's approach.
