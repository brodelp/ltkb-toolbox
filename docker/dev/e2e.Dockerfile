# Playwright and its browsers, for the e2e service in compose.dev.yaml. The tests come from
# the bind-mounted workspace. The image is pinned here so Dependabot updates it with the one in
# the root Dockerfile; both must match @playwright/test in e2e/package.json (ci/check-versions.sh checks).
FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe
