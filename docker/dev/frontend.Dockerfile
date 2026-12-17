# Development image for the Vite dev server. Versions come from .env.
ARG NODE_VERSION
FROM node:${NODE_VERSION}-slim

# The base image's "node" user has uid 1000. Reuse it as the dev user.
RUN mkdir -p /workspace/frontend/node_modules \
    && chown -R node:node /workspace

USER node
WORKDIR /workspace/frontend
