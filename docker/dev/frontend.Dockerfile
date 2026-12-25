# Development image for the Vite dev server. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks).
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

# The base image's "node" user has uid 1000. Reuse it as the dev user.
RUN mkdir -p /workspace/frontend/node_modules \
    && chown -R node:node /workspace

USER node
WORKDIR /workspace/frontend
