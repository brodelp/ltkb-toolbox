#!/bin/sh
# Lint and unit-test the frontend and the backend. Each is a target of the Dockerfile,
# so CI uses the same pinned versions as development and production.
#
#   ci/lint-test.sh             both
#   ci/lint-test.sh frontend    only the frontend (CI runs the two as separate jobs)
#   ci/lint-test.sh backend     only the backend
. "$(dirname "$0")/env.sh"

what="${1:-all}"
case "$what" in
  all | frontend | backend) ;;
  *)
    echo "usage: ci/lint-test.sh [frontend|backend]" >&2
    exit 2
    ;;
esac

# Base image pins: fails in seconds, before the slow builds.
sh ci/check-versions.sh

# $BUILD_ARGS is deliberately unquoted: it holds several flags.
if [ "$what" != "backend" ]; then
  docker build --target frontend-check $BUILD_ARGS .
fi
if [ "$what" != "frontend" ]; then
  docker build --target backend-check $BUILD_ARGS .
fi
