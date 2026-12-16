# Tasks

## 1. Repository scaffold

- [ ] 1.1 Create `frontend/` (Vite, React, TypeScript) and verify `npm run build` produces a `dist/` folder
- [ ] 1.2 Create `backend/` (FastAPI, dependencies pinned with a lockfile) and verify the app starts and `GET /api/health` answers
- [ ] 1.3 Pin Node and Python versions in `.nvmrc`/`.python-version` and the lockfiles, and verify a clean install succeeds from them
- [ ] 1.4 Add lint and format configuration for both sides and verify `npm run lint` and the backend linter pass on the scaffold

## 2. Registry, routing and navigation (TB-01 to TB-05)

- [ ] 2.1 Define the typed registry entry (name, description, route, lazy page, optional dataset declaration) and verify a unit test registers a fixture tool
- [ ] 2.2 Generate routes from the registry and verify a test that loads `/example` directly and after a reload opens the fixture tool (TB-03)
- [ ] 2.3 Build the tool list page with its empty state and verify tests for three tools and for no tools (TB-01)
- [ ] 2.4 Build the navigation with a text-and-structure marker for the current tool and verify a test finds `aria-current` on it (TB-04)
- [ ] 2.5 Build the "Page not found" page and verify `/no-such-tool` shows it inside the frame with a link to the tool list (TB-05)
- [ ] 2.6 Add the backend tool-router list and a consistency test, and verify it fails when the frontend and backend lists differ

## 3. Page frame and appearance (TB-06, TB-07, TB-09)

- [ ] 3.1 Install USWDS, bundle its fonts, icons and assets locally, and verify the built app references no external origin
- [ ] 3.2 Build shared layout components (header, footer, page body, skip link) wrapping USWDS, and verify a tool page uses only these and no direct USWDS import
- [ ] 3.3 Add the branding, copyright text and HHS Vulnerability Disclosure Policy link as clearly marked placeholders, and verify a test finds the link on the tool list, a tool route and the not-found page (TB-07)
- [ ] 3.4 Set the document title from the current tool and verify tests for the root and a tool route (TB-06)
- [ ] 3.5 Record the real branding assets and footer wording as an open item for the owner, and verify it is listed in the change's follow-up notes

## 4. Data manifest, metadata and failure handling (TB-08, TB-12, TB-14, TB-16, TB-17)

- [ ] 4.1 Define the dataset manifest format and the data directory, and verify a sample manifest loads at startup
- [ ] 4.2 Expose `GET /api/meta` (data source, dataset date, app version) and verify a backend test with a fixture manifest
- [ ] 4.3 Show source, date and version in the frame for a tool with a dataset, and version only for one without, and verify both in a frontend test (TB-08)
- [ ] 4.4 Fail loudly on a missing or malformed manifest, report failure at `/api/health` naming the dataset, and verify backend tests for both cases (TB-16, TB-17)
- [ ] 4.5 Show the data-load error message inside the frame and verify it exposes no file path or stack trace (TB-17)
- [ ] 4.6 Open data read-only and refuse non-GET requests to the app, and verify a test that a POST is rejected (TB-12, TB-14)
- [ ] 4.7 Verify that replacing the fixture dataset and restarting changes the shown date, and that it does not change without a restart (TB-14)

## 5. Serving, security headers and no third-party calls (TB-11, TB-13, TB-15)

- [ ] 5.1 Serve the built frontend from FastAPI with a fallback to `index.html` for non-API paths, and verify a request for `/example` returns the app
- [ ] 5.2 Add a Content-Security-Policy limited to the app's own origin and verify USWDS works under it with no console errors
- [ ] 5.3 Add a Playwright test that records requests on each page and asserts all are same-origin (TB-13)
- [ ] 5.4 Run the Playwright suite in Chromium, Firefox and WebKit and verify it passes, with Edge covered by the Chromium run (TB-11)

## 6. Accessibility (TB-10)

- [ ] 6.1 Add Playwright with axe-core for the tool list, the not-found page and a fixture tool, and verify zero WCAG 2.1 AA violations
- [ ] 6.2 Add a keyboard test that the first Tab stop is "Skip to main content" and that navigation links are reachable with a visible focus indicator
- [ ] 6.3 Write a short manual accessibility checklist for tool changes in `docs/` and verify it is linked from `docs/spec-standard.md`

## 7. Packaging and CI (TB-15)

- [ ] 7.1 Write a multi-stage `Dockerfile` (non-root user, pinned bases, version passed as a build argument) and verify the image builds and shows the version in the footer
- [ ] 7.2 Write `compose.yaml` with one service, the data directory mounted read-only, a restart policy and a health check, and verify `docker compose up` serves the tool list
- [ ] 7.3 Add `lint`, `test` and `build` stages to `.gitlab-ci.yml`, keeping the existing SAST and secret detection jobs, and verify the pipeline passes on a branch
- [ ] 7.4 Document how to run, test, build and replace the dataset in `README.md` and verify the documented commands run as written

## 8. Integration check

- [ ] 8.1 From the built container, load the tool list, a fixture tool, the not-found page and `/api/health`, and verify each matches the spec scenarios in `specs/toolbox-shell/spec.md`

## Workflow follow-up

- Archive this change after review, then start the tool changes (`add-ro2`, `add-dili-score`, `add-chem-search`), each adding one registry entry.
