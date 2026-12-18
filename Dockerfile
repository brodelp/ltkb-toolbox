# Production image, plus lint-and-test targets for CI.
#
# Base images are pinned below by tag and digest, and Dependabot updates them. Keep each
# image's pin the same here and in docker/dev/ (ci/check-versions.sh checks this).
# The uv version comes from .env. Pass it as a build argument:
#   docker compose build            (reads .env itself)
#   docker build $(sed -n 's/^\([A-Z_]*=.*\)/--build-arg \1/p' .env) .
#
# Targets:
#   frontend-check  lint and unit-test the frontend
#   backend-check   lint and test the backend
#   production      the runnable app (the default: it is the last stage)
#   e2e-app         the runnable app with the fixture data in /data, for browser tests
#   e2e-tests       the Playwright image with the browser tests installed
#
# The browser tests need the app built with fixture tools: --build-arg VITE_MODE=e2e.
# ci/e2e.sh does all of this.

# ---------- frontend ----------
FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS frontend-deps
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM frontend-deps AS frontend-check
COPY frontend/ ./
# One frontend test compares the registry with the backend's tool list.
COPY backend/app/api_tools.json /build/backend/app/api_tools.json
RUN npm run lint && npm test

FROM frontend-deps AS frontend-build
ARG VITE_MODE=production
COPY frontend/ ./
RUN npm run build -- --mode ${VITE_MODE}

# ---------- backend ----------
FROM python:3.13.18-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7 AS backend-base
ARG UV_VERSION
RUN pip install --no-cache-dir "uv==${UV_VERSION}"
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_LINK_MODE=copy
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./

FROM backend-base AS backend-runtime-deps
RUN uv sync --frozen --no-dev --no-install-project

FROM backend-base AS backend-check
RUN uv sync --frozen --no-install-project
COPY backend/ ./
RUN uv run ruff check . && uv run ruff format --check . && uv run pytest -q

# ---------- runtime ----------
FROM python:3.13.18-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7 AS runtime
ARG APP_VERSION=dev

# Security fixes: the base image can lag behind Debian's patched packages, so upgrade them
# here (ci/scan-image.sh fails the build on fixable HIGH and CRITICAL findings). The app does
# not install anything at run time, so pip, whose vendored libraries the scan also flags, goes.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip uninstall -y pip

RUN useradd --system --uid 10001 --no-create-home app
COPY --from=backend-runtime-deps /opt/venv /opt/venv
WORKDIR /app
COPY backend/app ./app
COPY --from=frontend-build /build/frontend/dist ./static

ENV PATH="/opt/venv/bin:${PATH}" \
    PYTHONUNBUFFERED=1 \
    LTKB_STATIC_DIR=/app/static \
    LTKB_DATA_DIR=/data \
    APP_VERSION=${APP_VERSION}

USER app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# ---------- browser tests ----------
# The app with fixture data baked in, so no bind mounts are needed (CI runners that use
# docker-in-docker cannot bind-mount files from the job).
FROM runtime AS e2e-app
COPY e2e/data /data

# Playwright and its browsers, with the tests copied in.
FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe AS e2e-tests
WORKDIR /e2e
COPY e2e/package.json e2e/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY e2e/ ./

# ---------- default ----------
# Docker builds the last stage when no --target is given. Keep this one last.
FROM runtime AS production
