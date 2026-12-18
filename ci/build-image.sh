#!/bin/sh
# Build the production image. Usage: ci/build-image.sh <version>
# The version is shown in the app footer and used as the image tag.
. "$(dirname "$0")/env.sh"

if [ $# -ne 1 ] || [ -z "$1" ]; then
  echo "usage: ci/build-image.sh <version>" >&2
  exit 2
fi

dbuild image $BUILD_ARGS --build-arg APP_VERSION="$1" -t "ltkb-toolbox:$1" .
