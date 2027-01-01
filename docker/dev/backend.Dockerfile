# Development image for the FastAPI backend. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks); the uv version comes from .env.
FROM python:3.15.3-slim@sha256:0f67aa500f18586fe4e9bb124c4431661e28e5254fddab76027fc8b8fc751b8a

ARG UV_VERSION
RUN pip install --no-cache-dir "uv==${UV_VERSION}"

RUN useradd --create-home --uid 1000 dev \
    && mkdir -p /workspace /opt/venv \
    && chown -R dev:dev /workspace /opt/venv

USER dev
WORKDIR /workspace/backend
# UV_PYTHON_DOWNLOADS=never: use only the base image's Python, as the production image does.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_PYTHON_DOWNLOADS=never \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
