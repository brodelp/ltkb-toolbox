# Tasks

## 1. Containerized development

- [x] 1.1 Pin Node, Python and the Playwright image in one versions file read by the compose files and the production `Dockerfile`, and verify `docker compose -f compose.dev.yaml config` shows the pinned values
- [x] 1.2 Check that the repo's drive is in Docker Desktop's file-sharing list, write the dev images in `docker/dev/` (non-root user, pinned bases), and verify `node --version` and `python --version` in them match the pins
- [x] 1.3 Write `compose.dev.yaml` with `backend`, `frontend` and `workspace` services, source bind-mounted, `node_modules` and the Python virtual environment in named volumes, and data mounted read-only, and verify `docker compose -f compose.dev.yaml up` starts all three
- [x] 1.4 Add the `e2e` profile on the Playwright image with a larger shared-memory setting, and verify `docker compose -f compose.dev.yaml --profile e2e run --rm e2e npx playwright --version` runs
- [x] 1.5 Add `.devcontainer/devcontainer.json` attached to the `workspace` service with Python, ESLint and Prettier extensions, and verify VS Code opens the repo in it and a terminal there runs `git status`

## 2. Repository scaffold

- [x] 2.1 Create `frontend/` (Vite, React, TypeScript) inside the dev stack and verify `npm run build` produces a `dist/` folder
- [x] 2.2 Create `backend/` (FastAPI, dependencies pinned with a lockfile) and verify the app starts in the dev stack and `GET /api/health` answers
- [x] 2.3 Add lint and format configuration for both sides and verify `npm run lint` and the backend linter pass on the scaffold, run from the `workspace` service
- [x] 2.4 Configure Vite and uvicorn to poll for changes in development only, and verify that editing a React file and a Python file each reloads in the dev stack, and that `/api/health` is reachable through the frontend proxy

## 3. Registry, routing and navigation (TB-01 to TB-05)

- [x] 3.1 Define the typed registry entry (name, description, route, lazy page, optional dataset declaration) and verify a unit test registers a fixture tool
- [x] 3.2 Generate routes from the registry and verify a test that loads `/example` directly and after a reload opens the fixture tool (TB-03)
- [x] 3.3 Build the tool list page with its empty state and verify tests for three tools and for no tools (TB-01)
- [x] 3.4 Build the navigation with a text-and-structure marker for the current tool and verify a test finds `aria-current` on it (TB-04)
- [x] 3.5 Build the "Page not found" page and verify `/no-such-tool` shows it inside the frame with a link to the tool list (TB-05)
- [x] 3.6 Add the backend tool-router list and a consistency test, and verify it fails when the frontend and backend lists differ

## 4. Page frame and appearance (TB-06, TB-07, TB-09)

- [x] 4.1 Install USWDS, bundle its fonts, icons and assets locally, and verify the built app references no external origin
- [x] 4.2 Build shared layout components (header, footer, page body, skip link) wrapping USWDS, and verify a tool page uses only these and no direct USWDS import
- [x] 4.3 Add the branding, copyright text and HHS Vulnerability Disclosure Policy link as clearly marked placeholders, and verify a test finds the link on the tool list, a tool route and the not-found page (TB-07)
- [x] 4.4 Set the document title from the current tool and verify tests for the root and a tool route (TB-06)
- [x] 4.5 Record the real branding assets and footer wording as an open item for the owner, and verify it is listed in the change's follow-up notes

## 5. Data manifest, metadata and failure handling (TB-08, TB-12, TB-14, TB-16, TB-17)

- [x] 5.1 Define the dataset manifest format and the data directory, and verify a sample manifest loads at startup
- [x] 5.2 Expose `GET /api/meta` (data source, dataset date, app version) and verify a backend test with a fixture manifest
- [x] 5.3 Show source, date and version in the frame for a tool with a dataset, and version only for one without, and verify both in a frontend test (TB-08)
- [x] 5.4 Fail loudly on a missing or malformed manifest, report failure at `/api/health` naming the dataset, and verify backend tests for both cases (TB-16, TB-17)
- [x] 5.5 Show the data-load error message inside the frame and verify it exposes no file path or stack trace (TB-17)
- [x] 5.6 Open SQLite data read-only and ensure no route accepts a state-changing method, and verify tests that POST, PUT, PATCH and DELETE are refused on every shipped route and that a write to a read-only database fails (TB-12, TB-14). A tool may still use POST for a read-only query, such as a structure search, by adding its own route
- [x] 5.7 Verify that replacing the fixture dataset and restarting changes the shown date, and that it does not change without a restart (TB-14)

## 6. Serving, security headers and no third-party calls (TB-11, TB-13, TB-15)

- [x] 6.1 Serve the built frontend from FastAPI with a fallback to `index.html` for non-API paths, and verify a request for `/example` returns the app
- [x] 6.2 Add a Content-Security-Policy limited to the app's own origin and verify USWDS works under it with no console errors
- [x] 6.3 Add a Playwright test that records requests on each page and asserts all are same-origin (TB-13)
- [x] 6.4 Run the Playwright suite through the `e2e` profile in Chromium, Firefox and WebKit and verify it passes, with Edge covered by the Chromium run (TB-11)

## 7. Accessibility (TB-10)

- [x] 7.1 Add Playwright with axe-core, run through the `e2e` profile, for the tool list, the not-found page and a fixture tool, and verify zero WCAG 2.1 AA violations
- [x] 7.2 Add a keyboard test that the first Tab stop is "Skip to main content" and that navigation links are reachable with a visible focus indicator
- [x] 7.3 Write a short manual accessibility checklist for tool changes in `docs/` and verify it is linked from `docs/spec-standard.md`

## 8. Packaging and CI (TB-15)

- [x] 8.1 Write a multi-stage `Dockerfile` (non-root user, pinned bases, version passed as a build argument) and verify the image builds and shows the version in the footer
- [x] 8.2 Write `compose.yaml` with one service, the data directory mounted read-only, a restart policy and a health check, and verify `docker compose up` serves the tool list
- [x] 8.3 Add `lint`, `test` and `build` stages to `.gitlab-ci.yml`, keeping the existing SAST and secret detection jobs, using the same pinned versions as development, and verify the YAML parses and the `docker build` commands pass locally (the run on a GitLab branch is tracked in `add-github-ci` task 4.2)
- [x] 8.4 Document how to run, test, build and replace the dataset in `README.md`, including the dev stack, the `e2e` profile and how to reinstall dependencies into the named volumes, and verify the documented commands run as written

## 9. Integration check

- [x] 9.1 From the built container, load the tool list, a fixture tool, the not-found page and `/api/health`, and verify each matches the spec scenarios in `specs/toolbox-shell/spec.md`

## Workflow follow-up

- Open item for the owner: supply the real institutional branding assets, organisation name and copyright holder. The shell shows marked placeholders from `frontend/src/config/site.ts` until then.
- Pending: the first pipeline run on the FDA GitLab (the repo was not reachable when this change was applied). It is verified in `add-github-ci` task 4.2.
- Archive this change after review, then start the tool changes (`add-ro2`, `add-dili-score`, `add-chem-search`), each adding one registry entry.
