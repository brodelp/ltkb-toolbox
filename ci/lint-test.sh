#!/bin/sh
# Lint and unit-test the frontend and the backend. Each is a target of the Dockerfile,
# so CI uses the same pinned versions as development and production.
. "$(dirname "$0")/env.sh"

# $BUILD_ARGS is deliberately unquoted: it holds several flags.
docker build --target frontend-check $BUILD_ARGS .
docker build --target backend-check $BUILD_ARGS .
