# Design

## Context

The repo has no application code, only per-tool specs, datasets and `docs/spec-standard.md`. Constraints that shape the approach:

- Chem Search needs a server for substructure search. RO2 and DILI Score are client-side and DILI Score sends no user data to a server (RO-66, DILI Score overview).
- The standard asks for one deployable application, read-only data replaced by restart, and no third-party calls.
- Hosting is a cloud VM, so the app ships as a container, with Docker Compose acceptable. Code lives in an FDA GitLab repo, whose pipeline already runs SAST and secret detection.
- The dataset is treated as constant for now.

## Goals / Non-Goals

**Goals:**

- A runnable app a tool can plug into by adding one registry entry and, if it needs a server, one API router.
- Everything a tool inherits (frame, navigation, version display, appearance, accessibility baseline) in one place.
- One container image, one Compose file, one CI pipeline that tests and builds it.

**Non-Goals:**

- Any tool's behavior, import or API.
- The molecule editor and chemistry toolkit. They belong to the Chem Search change.
- VM provisioning, TLS and DNS.

## Decisions

### D1. React + TypeScript + Vite frontend, FastAPI backend, one image

The frontend is a single-page app built by Vite. FastAPI serves the built files and falls back to `index.html` for any non-API path, so client routes like `/ro2` work on reload (TB-03). All server endpoints live under `/api`.

*Alternatives:* a separate web server container (nginx) in front of the API, and server-side rendering. Both add moving parts for a small public read-only app, and a separate container works against "one deployable application" (TB-15).

### D2. Registry is a typed list in the frontend

Each tool contributes one entry: name, description, route, lazy-loaded page component, and an optional dataset declaration. The tool list, navigation and routes are all generated from that list, so adding a tool touches one file (TB-02). Pages are lazy-loaded so a tool's weight, such as a drawing editor, does not slow the others.

A tool that needs a server adds one FastAPI router under `/api/<tool>`, mounted from a backend list that mirrors the frontend one. A test checks that both lists agree on tool ids.

*Alternative:* the backend serves the registry as JSON. That makes the tool list depend on an API call for tools that are otherwise client-only.

### D3. Data declarations and the metadata the frame shows

A dataset is declared in one manifest file in the data directory (source name, date, file names). The backend reads it at startup, checks the files exist, and exposes it at `/api/meta` with the app version. The frame reads `/api/meta` to render TB-08. Client-only tools such as RO2 do not need a server call for their own data, but they still declare it so the frame can show its source and date.

The data directory is mounted read-only. Replacing the data and restarting is the only update path (TB-14). A missing or malformed manifest fails startup loudly and makes `/api/health` report failure (TB-16, TB-17).

*Alternative:* hard-code source and date in the frontend. That lets the displayed date drift from the real data.

### D4. SQLite is a per-tool data store, not a shell concern

The shell opens no database. SQLite is how a tool, starting with Chem Search, stores imported data, opened read-only with `mode=ro`. The shell supplies only the data directory, the manifest and the read-only rule.

### D5. Self-hosted assets and a strict content policy

Fonts, scripts and styles are bundled in the image and no CDN is used (TB-13). The server sends a Content-Security-Policy limited to its own origin, which makes a stray third-party request fail in tests. A Playwright test records requests on each page and asserts that all are same-origin.

### D6. Appearance: USWDS behind shared layout components

The shell uses the U.S. Web Design System (USWDS) for layout, typography, spacing, colour and component styles, with its fonts, icons and assets bundled in the image so no CDN is used (D5). All pages are built from shared layout components that wrap USWDS (TB-09). A tool uses those components and does not write page chrome. Wrapping keeps USWDS details out of tool code, so a tool never imports USWDS directly.

*Alternatives:* plain CSS with design tokens, and headless components with our own styling. Both mean writing and testing the component styles ourselves. USWDS also gives a government-standard look and tested accessible patterns, which suits Section 508 (TB-10).

### D7. Accessibility is tested from the start

The shell is built with semantic landmarks, a skip link and visible focus (TB-10). Playwright with axe-core runs on every page in CI, so a tool added later is checked by the same test. Automated checks do not cover all of WCAG, so each tool change still needs its own manual review.

### D8. Packaging

- One multi-stage Dockerfile: build the frontend, install backend dependencies, run as a non-root user, no dev tools in the final stage.
- A Compose file with one service, the data directory mounted read-only, a restart policy and a health check on `/api/health`.
- The version comes from the build, set from the git tag or commit, so the footer shows what is running (TB-08).

### D9. Repo layout

```
frontend/   React app, registry, shared layout and theme
backend/    FastAPI app, health and meta endpoints, tool routers
data/       dataset files and manifest (read-only at runtime)
Dockerfile
compose.yaml
```

Tool folders (`ro2/`, `dili-score/`, `chem-search/`) keep their `SPEC.md` and source datasets until their own changes move them.

### D10. CI

Add `lint`, `test` and `build` stages. `test` runs frontend unit tests, backend tests and the Playwright accessibility and no-external-request checks. `build` builds the image. The existing SAST and secret detection jobs are kept unchanged. Dependency and container scanning are candidates for a later change.

## Risks / Trade-offs

- **Python version drift** → pin the Python and Node versions in the Dockerfile and the CI image, and use lockfiles for both.
- **Registry and router lists disagree** → covered by the consistency test in D2.
- **USWDS ships its own JavaScript and assets that must work under the strict CSP** → verify in the shell with the CSP on, and use only the parts the shared components need.
- **Strict CSP breaks a later library that injects inline styles** → decided per library when it is added, and written down in that tool's design.
- **A shell with no tools is hard to see working** → the tests register fixture tools, and the empty state is itself specified (TB-01).
- **Automated accessibility checks give false confidence** → D7 states what they cover and require manual review per tool.

## Open Questions

- **Institutional branding assets and exact footer wording** (organisation name, logo, copyright text). The people who own this need to supply them. Until then the shell uses clearly marked placeholder text.
