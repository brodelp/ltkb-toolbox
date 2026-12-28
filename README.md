# LTKB Toolbox

One web application made of standalone tools for the Liver Toxicity Knowledge Base (LTKB): Chem Search, DILI Score and Rule-of-Two (RO2). This repo holds the toolbox shell. It provides the tool list, navigation, page frame, data and version display, shared design and accessibility. Each tool is added as its own change.

- What each tool does, and how specs are written: [`docs/spec-standard.md`](docs/spec-standard.md) and `<tool>/SPEC.md`.
- Planned and in-flight changes: `openspec/`.

**Stack:** React (TypeScript) and Vite for the frontend, FastAPI for the backend, SQLite for tool data, USWDS for the design. Everything runs in Docker. You need Docker (with Compose) and nothing else. Node and Python do not need to be installed.

Versions are pinned in two places. The Node, Python and Playwright base images are pinned by tag and digest in the `FROM` lines of the [`Dockerfile`](Dockerfile) and [`docker/dev/`](docker/dev), and each image must have the same pin in every file. The `uv` version is in [`.env`](.env). The dev images, the production image and CI all use these pins.

After pulling a change to the base images, rebuild the dev images once: `docker compose -f compose.dev.yaml build`.

## Run for development

```
docker compose -f compose.dev.yaml up -d
```

- Frontend with hot reload: <http://localhost:5173>
- Backend: <http://localhost:8000> (the frontend forwards `/api` to it)

The first start installs dependencies into Docker volumes, so it takes a minute. Stop with `docker compose -f compose.dev.yaml down`.

### Edit in VS Code

Open the repo in VS Code and choose **Reopen in Container**. It attaches to the `workspace` service, which has Node, Python, `uv` and git, and starts the other two. Editing inside the container avoids the mount problem described under Troubleshooting.

## Check your work

Run these from the repo root, with the dev stack running.

```
# Frontend: lint, format check, unit tests
docker compose -f compose.dev.yaml exec workspace sh -c "cd frontend && npm run lint && npm test"

# Backend: lint, format check, tests
docker compose -f compose.dev.yaml exec workspace sh -c "cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest"
```

### Browser tests

These run Chromium, Firefox and WebKit in the official Playwright image, against the production serving path (FastAPI, strict content policy), with the real tools plus fixture tools that exist only in this build. Edge is covered by the Chromium run.

```
docker compose -f compose.dev.yaml exec workspace sh -c "cd frontend && npm run build:e2e"
docker compose -f compose.dev.yaml --profile e2e run --rm e2e npx playwright test
```

The first run after a fresh checkout also needs the test dependencies: `docker compose -f compose.dev.yaml exec workspace sh -c "cd e2e && npm ci"`.

New tools follow the [accessibility checklist](docs/accessibility-checklist.md).

## Change dependencies

Edit `frontend/package.json` or `backend/pyproject.toml` inside the container (or with `npm install` / `uv add` in the `workspace` service), commit the lockfile, then restart so the servers pick it up:

```
docker compose -f compose.dev.yaml restart frontend backend
```

The servers reinstall automatically when a lockfile changes.

## Add a tool

1. Add one entry to `frontend/src/registry/index.ts`. The tool list, navigation and routes follow from it.
2. If the tool needs a server side, add its router to `backend/app/tools.py`, its id to `backend/app/api_tools.json`, and `hasApi: true` to its registry entry. A test checks the two lists agree.
3. Build pages from `frontend/src/layout/components.tsx`. Do not import USWDS directly. A test enforces this.

## Run in production

For a cloud VM:

```
APP_VERSION=1.0.0 docker compose up -d --build
```

On Windows PowerShell: `$env:APP_VERSION="1.0.0"; docker compose up -d --build`.

It serves the app on port 8000 (set `PORT` to change it), as a non-root user with a read-only filesystem. Check it with <http://localhost:8000/api/health>. The footer shows the version.

### Replace the dataset

Data lives in `data/`, mounted read-only. Replace the files and `data/manifest.json`, then restart:

```
docker compose restart toolbox
```

The app reads data once at start, so a replaced dataset only shows after a restart. If a declared file is missing, the app logs which dataset it is, `/api/health` answers 503, and the tool shows a plain message in place of its page.

The RO2 dataset (`data/ro2.json`) is declared in `data/manifest.json` as the `ro2` dataset and is served to the tool at `/api/ro2/drugs`. It is declared with the date `unknown`. The export date is not recorded anywhere, and a guessed date would look authoritative to every visitor, so the real one is pending from whoever maintains the source export. When the data is replaced, supply it by editing the `date` field of the `ro2` entry in `data/manifest.json`.

## Continuous integration

CI runs on GitHub Actions. The workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml). It only calls a script in [`ci/`](ci), so the same steps can be run locally. The scripts build from the same pinned base images and read the `uv` version from [`.env`](.env), so CI uses the same versions as development and production.

| Step | Script | GitHub job |
| --- | --- | --- |
| Lint and unit tests | `ci/lint-test.sh [frontend\|backend]` | `lint-test-frontend`, `lint-test-backend` |
| Build the dev images and check their toolchains start | `ci/dev-images.sh` | `dev-images` |
| Build the production image | `ci/build-image.sh <version>` | `build-image` |
| Browser tests (Chromium, Firefox, WebKit) | `ci/e2e.sh [playwright arguments]` | `browser-tests` |

The workflow runs on pushes, pull requests, every Monday and by hand. It uses only actions published by GitHub (`checkout`, `upload-artifact` and the CodeQL actions), each pinned to a commit.

To run a step yourself, you only need Docker. From the repository root (in Git Bash on Windows):

```
sh ci/lint-test.sh                          # lint and unit tests, frontend and backend
sh ci/build-image.sh local                  # builds ltkb-toolbox:local
sh ci/e2e.sh                                # all browser tests
sh ci/e2e.sh --project=chromium             # arguments go to "playwright test"
```

`ci/e2e.sh` builds the production image with the real tools, the fixture tools and fixture data, starts it on a private Docker network, runs the tests in the Playwright image, and removes everything afterwards. Nothing is bind-mounted, so it also works on Docker-in-Docker runners. On a failure it prints the app log and copies Playwright's results to `ci-results/` (ignored by git). Playwright retries a failed test once in CI and reports one that then passes as flaky.

`ci/lint-test.sh` and `ci/e2e.sh` first run `ci/check-versions.sh`, which takes seconds. It fails when a base image in a `FROM` line has no digest, when one image is pinned differently in two Dockerfiles, or when the Playwright image's tag is not `v<version>-noble` for the `@playwright/test` version in `e2e/package.json`. Run it on its own with `sh ci/check-versions.sh`. To find the digest for a new tag, run `docker buildx imagetools inspect <image:tag>`.

### Security checks

| Check | Where it runs | What it does |
| --- | --- | --- |
| Code scanning | [`codeql.yml`](.github/workflows/codeql.yml) | CodeQL scans the JavaScript/TypeScript and Python code on pushes to `main`, on pull requests and every Monday. Results are under Security, Code scanning. |
| Image scan | `build-image` job, `ci/scan-image.sh <image>` | Trivy checks the built production image. It fails the job on a HIGH or CRITICAL vulnerability that has a fix. On `main` and on the Monday run the report also goes to Security, Code scanning. |
| Dependency updates | [`dependabot.yml`](.github/dependabot.yml) | Weekly pull requests for `frontend`, `e2e`, `backend` (uv), the base images in `Dockerfile` and `docker/dev/`, and the Actions pins. Minor and patch updates are grouped. A base image update changes the tag and digest in every Dockerfile in one pull request. |
| Secret scanning | Repository setting | GitHub scans for secrets and blocks a push that contains one (push protection). This is a setting, not a file, so check it under Settings, Code security if it looks missing. |

If the image scan fails, update the package it names (the `runtime` stage upgrades Debian packages on every build, so a rebuild often fixes it). If a finding cannot be fixed, add its id to a `.trivyignore` file at the repository root with a comment giving the reason and a review date. Findings with no fix yet never fail the scan.

Dependabot updates the `@playwright/test` package (npm) and the Playwright image (docker) in separate pull requests, and `ci/check-versions.sh` fails each one alone. Add the matching change to one of them before merging: bump the image tag and digest in `Dockerfile` and `docker/dev/e2e.Dockerfile`, or the package in `e2e/package.json` and its lockfile.

Some pins are not updated by Dependabot and need a manual bump: the `uv` version in [`.env`](.env) (a build argument, which Dependabot cannot read) and the Trivy image digest in `ci/scan-image.sh`. Trivy downloads its vulnerability database from `ghcr.io`; no project data is sent. Only CI does this, not the app.

To scan locally, build an image and scan it (Docker only):

```
sh ci/build-image.sh local
sh ci/scan-image.sh ltkb-toolbox:local
```

## Troubleshooting

**Changes are not picked up, or `node_modules` looks empty.** On Docker Desktop's VM backend, a file rename-replace made from Windows directly inside `frontend/` or `e2e/` (for example `sed -i`, or an editor that saves atomically) can detach the dependency volume from running containers. Plain edits and edits made inside the dev container are fine. To recover:

```
docker compose -f compose.dev.yaml up -d --force-recreate
```

If dependencies were installed into the Windows folder in the meantime, the stray `frontend/node_modules` or `e2e/node_modules` there can be deleted. Git ignores them.

**A service says its dependency folder "is not a volume mount".** Same cause, same fix.

**The repo's drive is not shared with Docker.** In Docker Desktop, open Settings, Resources, File sharing, and add the drive that holds this repo.
