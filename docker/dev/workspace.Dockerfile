# Editing, linting and test image: both pinned toolchains plus git.
# VS Code attaches to this one through .devcontainer/.
# Base images are pinned here (keep them in step with the root Dockerfile, ci/check-versions.sh
# checks); the uv version comes from .env.
FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS node

FROM python:3.15.3-slim@sha256:b70a7fb3e60ceaf202ec9643be7d05cfddd334840ec58c54cda64242d743e41d
ARG UV_VERSION

# Node, copied from the pinned node image so both toolchains stay in step.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

RUN apt-get update \
    && apt-get install -y --no-install-recommends git openssh-client \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir "uv==${UV_VERSION}"

RUN useradd --create-home --uid 1000 dev \
    && mkdir -p /opt/venv /workspace/frontend/node_modules /workspace/e2e/node_modules \
    && chown -R dev:dev /workspace /opt/venv \
    && git config --system --add safe.directory /workspace

USER dev
WORKDIR /workspace
# UV_PYTHON_DOWNLOADS=never: use only the base image's Python, as the production image does.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_PYTHON_DOWNLOADS=never \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
