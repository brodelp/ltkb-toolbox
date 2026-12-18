# Tasks

## 1. Baseline and code scanning

- [x] 1.1 Record baseline timings of the four existing jobs from the last three runs on `main` (`gh run list` / `gh run view`) and write them in this file under Workflow follow-up; verify the numbers match the Actions UI
- [x] 1.2 Look up the current release and full commit SHA of `github/codeql-action` and add `.github/workflows/codeql.yml` (D1): `javascript-typescript` and `python`, `build-mode: none`, triggers on `main`, pull requests and weekly, `security-events: write` on that job only, action pinned by SHA with the version in a comment; verify with `actionlint` and with a run on a branch that completes and lists results under Security > Code scanning

## 2. Dependency updates

- [x] 2.1 Add `.github/dependabot.yml` (D3) for `npm` (`/frontend`, `/e2e`), `uv` (`/backend`), `docker` (`/`) and `github-actions` (`/`), weekly, grouped minor and patch updates, a small open-pull-request limit; verify the file with GitHub's Dependabot config check (Insights > Dependency graph > Dependabot shows each ecosystem without an error) and that each `directory` contains the expected manifest

## 3. Image scan

- [x] 3.1 Add `ci/scan-image.sh <image>` (D4) running the Trivy container pinned by digest, failing on fixable `HIGH` and `CRITICAL` findings, with the Docker socket mounted and a header comment that it is for plain Docker hosts; verify it passes on `ltkb-toolbox:<version>` built by `ci/build-image.sh`, and fails with a clear message against an image that has a known fixable vulnerability (for example an old `python:3.9` tag, pulled only for this check and then removed)
- [x] 3.2 Clear the findings the first scan reports (found in 3.1: 11 Debian packages and 5 libraries vendored inside pip, all fixable HIGH) by upgrading the OS packages and removing pip in the `runtime` stage of the `Dockerfile`; verify `ci/scan-image.sh` passes on a fresh `ci/build-image.sh` image and all 78 browser tests still pass with `ci/e2e.sh` (done 2026-12-18)
- [x] 3.3 Call the script from the `build-image` job after the build, upload its SARIF report on `main` and the schedule with `security-events: write` on that job only, and add a weekly `schedule` trigger to `.github/workflows/ci.yml` (the whole workflow runs, so the scan reruns against fresh advisories); verify with `actionlint`, a branch run where the scan step appears and passes, and a `main` run whose findings (or an empty result) show under Security > Code scanning
- [x] 3.4 Create `.trivyignore` only if 3.3 finds an advisory that cannot be fixed, with one comment per entry giving the reason and a review date; verify the scan passes with it and fails again when an entry is removed. Skip this task, and say so, when nothing needs waiving Skipped: nothing needed waiving, so there is no `.trivyignore`.

## 4. Secret scanning

- [x] 4.1 With the user's approval, turn on secret scanning and push protection for the repository with `gh api -X PATCH repos/<owner>/<repo>` (`security_and_analysis`); verify with `gh api repos/<owner>/<repo> --jq .security_and_analysis` that both read `enabled`

## 5. Caching (go or no-go)

- [x] 5.1 Add the optional `CI_CACHE_DIR` support to `ci/lint-test.sh`, `ci/build-image.sh` and `ci/e2e.sh` (D5), a buildx `docker-container` builder and an `actions/cache` step keyed on lockfiles, `Dockerfile` and `.env` in the workflow; verify the scripts behave exactly as before with `CI_CACHE_DIR` unset (all three pass locally) and that a second run on a branch restores the cache and shows cached layers in the log (done and measured on PR #1)
- [x] 5.2 Compare job times against the baseline from 1.1. If the slowest job is not at least a third faster on a warm cache, revert 5.1, and record the numbers in the README instead; verify by the numbers from two warm runs Result: not faster, reverted (see design D5)

## 6. Documentation

- [x] 6.1 Extend the README "Continuous integration" section: what CodeQL, Dependabot, the image scan and secret scanning do, where results are, how to run `ci/scan-image.sh` locally, which pins are manual (`.env` versions, Trivy digest), and that secret scanning is a repository setting; verify every command in it runs as written

## Workflow follow-up

- Done 2026-12-18: PR #1 merged; the `main` run of CI and CodeQL passed, and Code scanning on `main` shows the CodeQL and Trivy analyses with no open alerts. All five Dependabot ecosystems ran without error.
- Archive this change after review.
- Baseline (runs 50323689523, 50324046992, 50327817958 on `main`, seconds per job): `browser-tests` 70, 84, 72; `lint-test-frontend` 31, 30, 27; `lint-test-backend` 20, 21, 21; `build-image` 23, 18, 21. The slowest job is `browser-tests` at about 70 to 85 s, so task 5.2 needs a warm-cache saving of at least about 25 s there.
- 2026-12-18, PR #1: CI (push and pull request) and CodeQL passed; CodeQL's analysis shows under Code scanning with 0 results; secret scanning and push protection read `enabled`. Still open after merge: 2.1 (Dependabot only reads the default branch, so check Insights > Dependency graph > Dependabot) and 3.3 (the scan report is uploaded only on `main` and on the schedule, so check Security > Code scanning after the first `main` run).
