# Design

## Context

See proposal.md for why. The workflow `.github/workflows/ci.yml` has four jobs (`lint-test-frontend`, `lint-test-backend`, `build-image`, `browser-tests`), each calling a script in `ci/`. Runs take about one to two minutes. Every action is published by GitHub and pinned to a commit SHA, and the workflow has read-only `contents` permission and no secrets. Versions of Node, Python, uv and Playwright are pinned in `.env` and passed to the Dockerfile as build arguments, so the Dockerfile's `FROM` lines are `node:${NODE_VERSION}-slim` and similar. The repository is public. The app itself makes no third-party calls, and this change keeps it that way: the new services below are contacted only by CI.

## Goals / Non-Goals

**Goals**
- Replace the lost SAST and secret detection, and add dependency and image scanning.
- Keep the existing rules: GitHub-owned actions only, pinned by SHA, least permissions, commands in `ci/*.sh`.
- Make scan failures actionable without blocking unrelated work.

**Non-Goals**
- Image signing, SBOMs, release publishing.
- Tuning for speed beyond what a measurement justifies (D5).

## Decisions

### D1. CodeQL in its own workflow

`.github/workflows/codeql.yml` uses `github/codeql-action` (GitHub-owned, pinned by SHA) for `javascript-typescript` and `python`, with `build-mode: none`. It runs on pushes to `main`, on pull requests, and weekly. Only this job gets `security-events: write`; the main workflow stays read-only. Results appear under the repository's Security tab.

*Alternative:* GitHub's "default setup" for code scanning. Rejected: it is a setting that is not recorded in the repository, so the version and trigger cannot be reviewed or pinned.

### D2. Secret scanning is a repository setting

Enable secret scanning and push protection through the GitHub API (`security_and_analysis`). No workflow or third-party action is needed. The README records that the setting exists, since it is not visible in the code.

*Alternative:* run gitleaks in CI. Rejected for now: it needs a third-party action or image, and push protection stops a secret before it lands, which is better than finding it afterwards. It can be added later if history scanning is wanted.

### D3. Dependabot, grouped and limited

`.github/dependabot.yml` covers `npm` (`/frontend`, `/e2e`), `uv` (`/backend`), `docker` (`/`) and `github-actions` (`/`). Updates run weekly, minor and patch updates are grouped into one pull request per ecosystem, and each ecosystem is limited to a few open pull requests. The `github-actions` entry keeps the SHA pins current, so the D4 pinning rule from the previous change does not rot.

Dependabot cannot read the `ARG`-based `FROM` lines, so the base-image versions in `.env` are still updated by hand. The README says so.

### D4. Image scan with Trivy, run from a script

`ci/scan-image.sh <image>` runs the Trivy container, pinned by digest, against the image `ci/build-image.sh` just built. It fails on fixable `HIGH` and `CRITICAL` findings (`--ignore-unfixed`), and a `.trivyignore` file with a reason per entry is the only way to waive one. The `build-image` job calls it after the build. The workflow also gets a weekly `schedule` trigger so a new advisory in an unchanged image shows up as a failed run rather than staying hidden.

The script reads the image through the Docker socket (`-v /var/run/docker.sock`). That is fine on GitHub's runners, which is the only place it is used, and the script's header says it is not meant for docker-in-docker.

The failure policy is a decision, not a default: the scan is a gate, because a warning nobody has to act on gets ignored. Unfixable findings never fail it, a waiver needs a written reason and review date, and the scheduled run keeps surprises off unrelated pull requests by surfacing new advisories on their own. On `main` and on the schedule the script also writes a SARIF report that `github/codeql-action/upload-sarif` (GitHub-owned, pinned by SHA) uploads, so findings are tracked under Security > Code scanning with the CodeQL results. That step needs `security-events: write`, granted only to that job.

Trivy downloads its vulnerability database from `ghcr.io`. This is CI only, sends no project data, and the app itself makes no new third-party call. Assumed acceptable under the third-party rule, which is about the app; the README will state it.

The first scan of the existing image failed with 16 fixable HIGH findings, so the gate could not start green. Debian packages in the base image were behind Debian's fixes (fixed by `apt-get upgrade` in the `runtime` stage), and the rest were libraries vendored inside `pip`, which the runtime never uses (fixed by uninstalling pip there). A newer `python:3.13-slim` tag did not exist, so a version bump was not an option. The upgrade makes the image depend on the build date as well as `.env`; that is accepted for a security gate.

*Alternatives:* `aquasecurity/trivy-action` (third-party action, breaks the GitHub-owned rule); Docker Scout or Grype (same trade-off, no advantage here).

### D5. Layer caching is optional and must earn its place

The scripts call plain `docker build`. Caching adds an optional `CI_CACHE_DIR`: when set, `ci/*.sh` build with `docker buildx build --cache-from type=local,src=… --cache-to type=local,dest=…,mode=max`, and the workflow restores and saves that directory with `actions/cache` (GitHub-owned), keyed on the lockfiles, `Dockerfile` and `.env`. When unset (local use), nothing changes. Local cache export needs a buildx builder with the `docker-container` driver, which the workflow creates.

Runs are already short, so the first task is to record baseline timings. Caching stays only if it saves a clear share of the run time (at least a third of the slowest job); otherwise the change is dropped and the baseline recorded in the README.

Measured locally with a fresh builder: a cold lint-and-test run took 21 s and a warm one 9.5 s with six steps cached. Two hazards shape the design. First, the key includes the ISO week and has no fallback key, so every job starts cold once a week; otherwise the `apt-get upgrade` layer from D4 would be served stale and the scan could stay red on an image that never picks up Debian fixes. Second, a cached `npm test` or `pytest` layer is not rerun when its inputs are unchanged, so re-running a job does not retest identical code.

*Alternatives:* `type=gha` cache (needs the runtime token exposed to the step, which means a third-party action); a registry cache (needs a package-write permission and secrets).

## Risks / Trade-offs

- **A new advisory in a base image fails an unrelated pull request** (accepted: the gate is the point) → only fixable `HIGH`/`CRITICAL` findings fail, `.trivyignore` allows a documented waiver, and the weekly run finds new advisories before a pull request does.
- **Dependabot noise** → grouping, a weekly schedule and an open-pull-request limit.
- **CodeQL false positives** → they are triaged in the Security tab; a dismissal needs a reason there. No query suppressions are added up front.
- **Pinned Trivy digest and action SHAs go stale** → Dependabot's `docker` and `github-actions` entries cover action SHAs. The Trivy digest in the script is not visible to Dependabot, so the README lists it as a manual pin.
- **Cache poisoning or growth** → the cache is keyed on content hashes, only read-write on `main` and read-only on pull requests from forks (GitHub's default), and the old directory is replaced on each save.
- **Settings are not in code** → the README records them, and a task verifies they are on.

## Migration Plan

Merge the workflow and config files first, then enable the repository settings. Rollback is deleting the new files and turning the settings off. Nothing is deployed.

## Open Questions

None.
