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
#   (default)       the runnable app
#
# For integration tests, build the app with fixture tools:
#   docker build --build-arg VITE_MODE=e2e -t ltkb-toolbox:fixtures ...
ARG NODE_VERSION
ARG PYTHON_VERSION
ARG UV_VERSION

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
