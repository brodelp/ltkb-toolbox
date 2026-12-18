# Sourced by the other ci scripts, never run on its own.
# Moves to the repository root and turns .env (the pinned tool versions) into
# docker build flags: NODE_VERSION=1 becomes --build-arg NODE_VERSION=1.
set -eu
cd "$(dirname "$0")/.."
BUILD_ARGS=$(tr -d '\r' < .env | sed -n 's/^\([A-Z_][A-Z_]*=.*\)/--build-arg \1/p' | tr '\n' ' ')
# Git Bash on Windows rewrites arguments such as /tmp into Windows paths. This turns that off and does nothing elsewhere.
export MSYS_NO_PATHCONV=1
