# Tasks

## 1. Shared CI scripts

- [x] 1.1 Add `ci/env.sh`, which turns `.env` into `--build-arg` flags, and `ci/lint-test.sh` and `ci/build-image.sh <version>`; verify each runs from the repo root and builds `frontend-check`, `backend-check` and the image with the pinned versions
- [x] 1.2 Add the `e2e-app` and `e2e-tests` Dockerfile targets (D2); verify `docker build --target e2e-app` and `--target e2e-tests` succeed with the `.env` build args and that the default target is unchanged
- [x] 1.3 Add `ci/e2e.sh` (D2, D5) and verify it runs all 78 browser tests against the container with no bind mounts, prints app logs and exits non-zero when a test fails (temporarily break one assertion), and removes its containers and network afterwards
- [x] 1.4 Add a check that `PLAYWRIGHT_VERSION` in `.env` equals the `@playwright/test` version in `e2e/package.json`, run by `ci/e2e.sh`; verify it fails with a clear message when they differ

## 2. GitLab CI

- [x] 2.1 Change the existing GitLab jobs to call `ci/lint-test.sh` and `ci/build-image.sh`, removing the inline `sed` line; verify the YAML parses, the stages and job names are unchanged, and the SAST and secret detection jobs are untouched
- [x] 2.2 Add a `when: manual` browser-test job that calls `ci/e2e.sh` and keeps `test-results` as an artifact on failure; verify the YAML parses and the job does not start in an automatic pipeline

## 3. GitHub Actions

- [x] 3.1 Add `.github/workflows/ci.yml` (D3, D4) with lint-test, image build and browser-test jobs that only call `ci/*.sh`, read-only `contents` permission, and `test-results` uploaded on failure; verify the file parses and `actionlint` reports no problems
- [x] 3.2 Document both pipelines in the README (what runs where, that GitLab is primary and the GitHub copy is a mirror, how to run `ci/*.sh` locally) and update `design.md` D11 of `toolbox-shell` with a pointer to this change; verify the README commands run as written

## 4. Integration

- [x] 4.1 Run all three `ci/*.sh` scripts locally from a clean checkout of the branch and verify they pass
- [ ] 4.2 With the user's approval to push, run the pipeline on a branch in GitLab and the workflow on the mirror in GitHub; verify lint, test and build pass on both, confirm the existing `lint`, `test` and `build` jobs from `toolbox-shell` pass in the same run, and record whether the FDA runner can run the manual browser-test job

## Workflow follow-up

- Task 4.2, GitHub half: done on 2026-12-17. Run 50101754472 on commit c514b07 passed `lint-test-frontend`, `lint-test-backend`, `build-image` and `browser-tests`. Still open: the GitLab pipeline run (the repo was not reachable), which also covers the `lint`, `test` and `build` jobs from `toolbox-shell`.
- If the FDA runner supports it, make the GitLab browser-test job automatic.
- Archive this change after review.
