# Tasks

## 1. Shared CI scripts

- [x] 1.1 Add `ci/env.sh`, which turns `.env` into `--build-arg` flags, and `ci/lint-test.sh` and `ci/build-image.sh <version>`; verify each runs from the repo root and builds `frontend-check`, `backend-check` and the image with the pinned versions
- [x] 1.2 Add the `e2e-app` and `e2e-tests` Dockerfile targets (D2); verify `docker build --target e2e-app` and `--target e2e-tests` succeed with the `.env` build args and that the default target is unchanged
- [x] 1.3 Add `ci/e2e.sh` (D2, D5) and verify it runs all 78 browser tests against the container with no bind mounts, prints app logs and exits non-zero when a test fails (temporarily break one assertion), and removes its containers and network afterwards
- [x] 1.4 Add a check that `PLAYWRIGHT_VERSION` in `.env` equals the `@playwright/test` version in `e2e/package.json`, run by `ci/e2e.sh`; verify it fails with a clear message when they differ

## 2. Remove GitLab CI

No GitLab runners are available, so GitLab CI is dropped (see proposal.md).

- [x] 2.1 Delete `.gitlab-ci.yml` and its `.dockerignore` entry; verify nothing outside the archived changes still refers to GitLab or `CI_COMMIT_*`

## 3. GitHub Actions

- [x] 3.1 Add `.github/workflows/ci.yml` (D3, D4) with lint-test, image build and browser-test jobs that only call `ci/*.sh`, read-only `contents` permission, and `test-results` uploaded on failure; verify the file parses and `actionlint` reports no problems
- [x] 3.2 Document the pipeline in the README (what runs, how to run `ci/*.sh` locally) and update `design.md` D11 of `toolbox-shell` with a pointer to this change; verify the README commands run as written

## 4. Integration

- [x] 4.1 Run all three `ci/*.sh` scripts locally from a clean checkout of the branch and verify they pass
- [x] 4.2 With the user's approval to push, run the workflow on GitHub; verify lint, test, build and browser tests pass. Done on 2026-12-17: run 50101754472 on commit c514b07 passed `lint-test-frontend`, `lint-test-backend`, `build-image` and `browser-tests`
- [x] 4.3 Push the GitLab removal and confirm the workflow still passes on the resulting commit. Done on 2026-12-18: run 50323689523 on commit 64646d1 passed all four jobs

## Follow-up

- Archive this change after 4.3.
- SAST and secret detection are no longer run anywhere. If wanted, add GitHub code scanning or secret scanning as a separate change.
