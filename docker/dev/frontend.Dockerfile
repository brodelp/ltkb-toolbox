# Development image for the Vite dev server. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks).
FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# The base image's "node" user has uid 1000. Reuse it as the dev user.
RUN mkdir -p /workspace/frontend/node_modules \
    && chown -R node:node /workspace

USER node
WORKDIR /workspace/frontend
