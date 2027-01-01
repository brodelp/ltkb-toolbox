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
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS frontend-deps
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM frontend-deps AS frontend-check
COPY frontend/ ./
# One frontend test compares the registry with the backend's tool list.
COPY backend/app/api_tools.json /build/backend/app/api_tools.json
# The RO2 data module is tested against the real dataset.
COPY data/ro2.json /build/data/ro2.json
RUN npm run lint && npm test

FROM frontend-deps AS frontend-build
ARG VITE_MODE=production
COPY frontend/ ./
RUN npm run build -- --mode ${VITE_MODE}

# ---------- backend ----------
FROM python:3.15.3-slim@sha256:0f67aa500f18586fe4e9bb124c4431661e28e5254fddab76027fc8b8fc751b8a AS backend-base
ARG UV_VERSION
RUN pip install --no-cache-dir "uv==${UV_VERSION}"
# Use only the base image's Python. If it does not satisfy requires-python in pyproject.toml,
# fail here rather than let uv download another Python that the runtime stage does not have.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./

FROM backend-base AS backend-runtime-deps
RUN uv sync --frozen --no-dev --no-install-project

FROM backend-base AS backend-check
RUN uv sync --frozen --no-install-project
COPY backend/ ./
# One backend test loads the real RO2 dataset from ../data.
COPY data/ro2.json /app/data/ro2.json
RUN uv run ruff check . && uv run ruff format --check . && uv run pytest -q

# ---------- runtime ----------
FROM python:3.15.3-slim@sha256:0f67aa500f18586fe4e9bb124c4431661e28e5254fddab76027fc8b8fc751b8a AS runtime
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
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199 AS e2e-tests
WORKDIR /e2e
COPY e2e/package.json e2e/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY e2e/ ./

# ---------- default ----------
# Docker builds the last stage when no --target is given. Keep this one last.
FROM runtime AS production
