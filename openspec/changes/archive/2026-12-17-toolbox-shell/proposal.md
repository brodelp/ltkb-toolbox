# Proposal

## Why

The three planned tools (Chem Search, DILI Score, RO2) are specified to rely on the toolbox for navigation, page frame, policy links, data source and version display, shared appearance, accessibility and deployment. None of that exists yet: the repo holds specs and datasets but no application. Each tool change would otherwise have to invent its own scaffold, so the shell has to land first.

## What Changes

- Add the application the tools plug into: a tool list at the root, one route per tool, and a single place where a tool is registered.
- Add the shared page frame (title, header, footer, institutional branding, copyright), a persistent way to move between tools, and the HHS Vulnerability Disclosure Policy link on every page.
- Add the data source, dataset date and app version display that any tool with data shows.
- Add one shared visual design (built on USWDS) and the accessibility baseline for everything outside a drawing or plotting canvas.
- Add containerized development: a dev Compose stack with hot reload, a `.devcontainer` for VS Code, and a Compose profile that runs browser tests in the official Playwright image. A developer needs only Docker, not local Node or Python.
- Add packaging: the app builds and runs as one container, with a Docker Compose file for a cloud VM, and the GitLab pipeline builds and tests it.
- The registry starts empty. The shell must handle that state, and each tool change adds its own entry.

## Capabilities

### New Capabilities

- `toolbox-shell`: what the toolbox provides to every tool. It covers the tool list and registration, routing, navigation, page frame, policy link, data source and version display, shared appearance, accessibility, browser support, access model, no third-party calls, read-only data, and single-application deployment.

### Modified Capabilities

None.

## Impact

- New top-level application code and build files in the repo. There is no existing code to change.
- Dev files are added: `compose.dev.yaml`, `docker/dev/` and `.devcontainer/`.
- `.gitlab-ci.yml` gains build and test stages. The existing SAST and secret detection jobs stay.
- Later changes (`add-ro2`, `add-dili-score`, `add-chem-search`) depend on this one and each add one registry entry.

**Out of scope:**

- Any tool's own behavior, data import or API.
- Choosing the molecule editor or the chemistry toolkit. Those belong to the Chem Search change.
- Hosting, DNS, TLS and VM provisioning. The deliverable is a container image and a Compose file.
- Accounts, uploads, analytics and persistence of user state.
