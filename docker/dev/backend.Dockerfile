# Development image for the FastAPI backend. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks); the uv version comes from .env.
FROM python:3.13.18-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7

ARG UV_VERSION
RUN pip install --no-cache-dir "uv==${UV_VERSION}"

RUN useradd --create-home --uid 1000 dev \
    && mkdir -p /workspace /opt/venv \
    && chown -R dev:dev /workspace /opt/venv

USER dev
WORKDIR /workspace/backend
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
