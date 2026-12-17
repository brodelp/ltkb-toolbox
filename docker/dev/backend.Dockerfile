# Development image for the FastAPI backend. Versions come from .env.
ARG PYTHON_VERSION
FROM python:${PYTHON_VERSION}-slim

ARG UV_VERSION
RUN pip install --no-cache-dir "uv==${UV_VERSION}"

RUN useradd --create-home --uid 1000 dev \
    && mkdir -p /workspace/backend/.venv \
    && chown -R dev:dev /workspace

USER dev
WORKDIR /workspace/backend
ENV UV_PROJECT_ENVIRONMENT=/workspace/backend/.venv \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
