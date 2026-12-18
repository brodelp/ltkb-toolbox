# Development image for the FastAPI backend. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks); the uv version comes from .env.
FROM python:3.15.3-slim@sha256:b70a7fb3e60ceaf202ec9643be7d05cfddd334840ec58c54cda64242d743e41d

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
