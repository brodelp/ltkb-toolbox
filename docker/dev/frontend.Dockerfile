# Development image for the Vite dev server. The base image is pinned here (keep it in step with
# the root Dockerfile, ci/check-versions.sh checks).
FROM node:26.15.0-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818

# The base image's "node" user has uid 1000. Reuse it as the dev user.
RUN mkdir -p /workspace/frontend/node_modules \
    && chown -R node:node /workspace

USER node
WORKDIR /workspace/frontend
