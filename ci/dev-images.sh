#!/bin/sh
# Build the development images (compose.dev.yaml, including the e2e profile) and check that
# their toolchains start. CI builds only the production Dockerfile otherwise, so a base image
# update could break the dev images unnoticed.
#
#   ci/dev-images.sh
#
# Nothing is bind-mounted, so it also works on Docker-in-Docker runners.
. "$(dirname "$0")/env.sh"

docker compose -f compose.dev.yaml --profile e2e build

check() {
  image="$1"
  shift
  echo "== $image"
  docker run --rm --entrypoint sh "$image" -c "$*"
}

check ltkb-dev-backend 'python --version && uv --version'
check ltkb-dev-frontend 'node --version && npm --version'
check ltkb-dev-workspace 'node --version && npm --version && npx --version && python --version && uv --version && git --version'
check ltkb-dev-e2e 'node --version'
echo "dev images: all toolchains start"
