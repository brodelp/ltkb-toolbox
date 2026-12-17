# Editing, linting and test image: both pinned toolchains plus git.
# VS Code attaches to this one through .devcontainer/.
ARG PYTHON_VERSION
ARG NODE_VERSION
FROM node:${NODE_VERSION}-slim AS node

FROM python:${PYTHON_VERSION}-slim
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
    && mkdir -p /workspace/backend/.venv /workspace/frontend/node_modules /workspace/e2e/node_modules \
    && chown -R dev:dev /workspace \
    && git config --system --add safe.directory /workspace

USER dev
WORKDIR /workspace
ENV UV_PROJECT_ENVIRONMENT=/workspace/backend/.venv \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
