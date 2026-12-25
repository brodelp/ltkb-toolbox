# Editing, linting and test image: both pinned toolchains plus git.
# VS Code attaches to this one through .devcontainer/.
# Base images are pinned here (keep them in step with the root Dockerfile, ci/check-versions.sh
# checks); the uv version comes from .env.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS node

FROM python:3.15.3-slim@sha256:b70a7fb3e60ceaf202ec9643be7d05cfddd334840ec58c54cda64242d743e41d
ARG UV_VERSION

# Node, copied from the pinned node image so both toolchains stay in step.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# libatomic1: the copied node binary needs it (Node 26 and later), and the node image has it
# but the python image does not. Running node and npm here fails the build if another
# library is missing.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git openssh-client libatomic1 \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir "uv==${UV_VERSION}" \
    && node --version && npm --version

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
