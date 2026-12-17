#!/bin/sh
# The Playwright image (PLAYWRIGHT_VERSION in .env) and the @playwright/test package must be
# the same version, or the browsers in the image do not match the test runner.
. "$(dirname "$0")/env.sh"

pinned=$(tr -d '\r' < .env | sed -n 's/^PLAYWRIGHT_VERSION=//p')
installed=$(sed -n 's/.*"@playwright\/test": *"\([^"]*\)".*/\1/p' e2e/package.json)

if [ -z "$pinned" ] || [ -z "$installed" ]; then
  echo "check-versions: could not read the Playwright version from .env or e2e/package.json" >&2
  exit 1
fi
if [ "$pinned" != "$installed" ]; then
  echo "check-versions: .env pins Playwright $pinned but e2e/package.json has @playwright/test $installed." >&2
  echo "Make them the same version." >&2
  exit 1
fi
echo "Playwright $pinned matches in .env and e2e/package.json"
