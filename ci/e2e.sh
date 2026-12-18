#!/bin/sh
# Run the browser tests (Chromium, Firefox and WebKit) against the production image built
# with the fixture tools and fixture data. Needs only a Docker daemon: nothing is bind-mounted,
# so it works on docker-in-docker runners too.
#
#   ci/e2e.sh                       all tests
#   ci/e2e.sh --project chromium    any arguments go to "playwright test"
#
# Results are copied to ci-results/ in the repository root.
. "$(dirname "$0")/env.sh"

sh ci/check-versions.sh

run_id="${E2E_RUN_ID:-$$}"
net="ltkb-e2e-net-$run_id"
app="ltkb-e2e-app-$run_id"
tests="ltkb-e2e-tests-$run_id"

cleanup() {
  docker rm -f "$app" "$tests" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo "Building the fixture app and the test image..."
dbuild e2e-app $BUILD_ARGS --build-arg VITE_MODE=e2e --build-arg APP_VERSION=e2e \
  --target e2e-app -t ltkb-toolbox:e2e-app .
dbuild e2e-tests $BUILD_ARGS --target e2e-tests -t ltkb-toolbox:e2e-tests .

docker network create "$net" >/dev/null

# The alias must not be "app": browsers treat a bare "app" as the .app domain and force HTTPS.
# Same hardening as compose.yaml: read-only filesystem, no capabilities, non-root user.
docker run -d --name "$app" --network "$net" --network-alias toolbox \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  ltkb-toolbox:e2e-app >/dev/null

echo "Waiting for the app to be healthy..."
healthy=0
for _ in $(seq 1 60); do
  if docker exec "$app" python -c "import urllib.request as u; u.urlopen('http://localhost:8000/api/health')" >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done
if [ "$healthy" -ne 1 ]; then
  echo "The app did not become healthy in 60 seconds. Its log:" >&2
  docker logs "$app" >&2 || true
  exit 1
fi

# Chromium needs more shared memory than the default.
status=0
docker run --name "$tests" --network "$net" --init --shm-size=1gb \
  -e BASE_URL=http://toolbox:8000 -e CI=1 \
  ltkb-toolbox:e2e-tests npx playwright test "$@" || status=$?

mkdir -p ci-results
docker cp "$tests:/e2e/test-results/." ci-results/ >/dev/null 2>&1 || true

if [ "$status" -ne 0 ]; then
  echo "Browser tests failed (exit $status). The app's log:" >&2
  docker logs "$app" >&2 || true
fi
exit "$status"
