# Sourced by the other ci scripts, never run on its own.
# Moves to the repository root and turns .env (the pinned tool versions) into
# docker build flags: NODE_VERSION=1 becomes --build-arg NODE_VERSION=1.
set -eu
cd "$(dirname "$0")/.."
BUILD_ARGS=$(tr -d '\r' < .env | sed -n 's/^\([A-Z_][A-Z_]*=.*\)/--build-arg \1/p' | tr '\n' ' ')
# Git Bash on Windows rewrites arguments such as /tmp into Windows paths. This turns that off and does nothing elsewhere.
export MSYS_NO_PATHCONV=1

# dbuild <cache-name> <docker build arguments...>
# Runs "docker build". When CI_CACHE_DIR is set (CI does this), it builds with buildx and keeps
# the layer cache in $CI_CACHE_DIR/<cache-name>, so a later run can reuse unchanged layers.
# Each build has its own name because a cache directory holds only the last build exported to it.
# Needs a buildx builder with the docker-container driver (the workflow creates one).
# The cache is written to a new directory and swapped in afterwards, so it cannot grow forever.
dbuild() {
  name="$1"
  shift
  if [ -z "${CI_CACHE_DIR:-}" ]; then
    docker build "$@"
    return
  fi
  mkdir -p "$CI_CACHE_DIR"
  docker buildx build --load \
    --cache-from "type=local,src=$CI_CACHE_DIR/$name" \
    --cache-to "type=local,dest=$CI_CACHE_DIR/$name-new,mode=max" \
    "$@"
  rm -rf "${CI_CACHE_DIR:?}/$name"
  mv "$CI_CACHE_DIR/$name-new" "$CI_CACHE_DIR/$name"
}
