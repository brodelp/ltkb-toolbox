# check=skip=InvalidDefaultArgInFrom

# Production image, plus lint-and-test targets for CI.
#
# Tool versions come from .env. Pass them as build arguments:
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
ARG NODE_VERSION
ARG PYTHON_VERSION
ARG UV_VERSION
ARG PLAYWRIGHT_VERSION

# ---------- frontend ----------
FROM node:${NODE_VERSION}-slim AS frontend-deps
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
FROM python:${PYTHON_VERSION}-slim AS backend-base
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
FROM python:${PYTHON_VERSION}-slim AS runtime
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
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble AS e2e-tests
WORKDIR /e2e
COPY e2e/package.json e2e/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY e2e/ ./

# ---------- default ----------
# Docker builds the last stage when no --target is given. Keep this one last.
FROM runtime AS production
