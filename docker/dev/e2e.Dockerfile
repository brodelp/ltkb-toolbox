# Playwright and its browsers, for the e2e service in compose.dev.yaml. The tests come from
# the bind-mounted workspace. The image is pinned here so Dependabot updates it with the one in
# the root Dockerfile; both must match @playwright/test in e2e/package.json (ci/check-versions.sh checks).
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
