#!/bin/sh
# Scan a built image for known vulnerabilities with Trivy. Usage: ci/scan-image.sh <image>
#
# Fails when the image has a HIGH or CRITICAL vulnerability that has a fix. Findings with no
# fix yet are ignored, because nobody can act on them. To waive a finding, add its id to
# .trivyignore with a comment giving the reason and a review date.
#
# Set TRIVY_SARIF=<file> to also write a SARIF report there (CI uploads it to the Security tab).
#
# This reads the image through the Docker socket, so it needs a plain Docker host. It is not
# meant for docker-in-docker, where the socket is not mounted the same way.
#
# Trivy downloads its vulnerability database from ghcr.io. No project data is sent.
. "$(dirname "$0")/env.sh"

if [ $# -ne 1 ] || [ -z "$1" ]; then
  echo "usage: ci/scan-image.sh <image>" >&2
  exit 2
fi
image="$1"

# Trivy version 0.77.0, pinned by digest.
TRIVY=aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36

# The database is kept in a named volume, so a second scan in the same job does not download it again.
set -- --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v ltkb-trivy-cache:/root/.cache \
  -v "$PWD:/work:ro"
ignore=""
if [ -f .trivyignore ]; then
  ignore="--ignorefile /work/.trivyignore"
fi

if [ -n "${TRIVY_SARIF:-}" ]; then
  mkdir -p "$(dirname "$TRIVY_SARIF")"
  out_dir=$(cd "$(dirname "$TRIVY_SARIF")" && pwd)
  out_file=$(basename "$TRIVY_SARIF")
  # The report never fails the run; the table scan below does.
  # $ignore is deliberately unquoted: it is empty or two words.
  docker run "$@" -v "$out_dir:/out" "$TRIVY" image \
    --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 0 \
    $ignore --format sarif --output "/out/$out_file" "$image"
fi

docker run "$@" "$TRIVY" image \
  --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 \
  $ignore --format table "$image"
