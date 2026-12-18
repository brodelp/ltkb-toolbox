#!/bin/sh
# Check the base image pins in Dockerfile and docker/dev/*.Dockerfile. Fails when:
#   - an external image in a FROM line has no sha256 digest (image:tag@sha256:<64 hex>);
#   - one image is pinned to two different tag@digest values across the files, which happens
#     when an update reaches only some of them;
#   - the Playwright image's tag is not v<version>-noble for the @playwright/test version in
#     e2e/package.json, because the browsers in the image must match the test runner.
. "$(dirname "$0")/env.sh"

playwright=$(sed -n 's/.*"@playwright\/test": *"\([^"]*\)".*/\1/p' e2e/package.json)
if [ -z "$playwright" ]; then
  echo "check-versions: could not read the @playwright/test version from e2e/package.json" >&2
  exit 1
fi

# awk reads each Dockerfile, skips FROM lines that name an earlier stage, and checks the rest.
awk -v playwright="$playwright" '
  FNR == 1 { split("", stages) }
  toupper($1) == "FROM" {
    i = 2
    while ($i ~ /^--/) i++          # skip flags such as --platform=...
    ref = $i
    if (toupper($(i + 1)) == "AS") stages[tolower($(i + 2))] = 1
    if (ref == "scratch" || (tolower(ref) in stages)) next
    sub(/\r$/, "", ref)
    where = FILENAME ":" FNR

    if (ref !~ /@sha256:[0-9a-f]+$/ || length(substr(ref, index(ref, "@sha256:") + 8)) != 64) {
      printf "check-versions: %s: %s has no digest. Write it as image:tag@sha256:<digest>\n", where, ref > "/dev/stderr"
      printf "  (docker buildx imagetools inspect <image:tag> prints the digest).\n" > "/dev/stderr"
      failed = 1
      next
    }
    nametag = substr(ref, 1, index(ref, "@") - 1)
    name = nametag
    tag = ""
    if (match(nametag, /:[^:\/]+$/)) {
      name = substr(nametag, 1, RSTART - 1)
      tag = substr(nametag, RSTART + 1)
    }

    if (name in pin) {
      if (pin[name] != ref) {
        printf "check-versions: %s pins %s, but %s pins %s.\n", where, ref, seen[name], pin[name] > "/dev/stderr"
        printf "  Use the same tag and digest for %s everywhere.\n", name > "/dev/stderr"
        failed = 1
      }
    } else {
      pin[name] = ref
      seen[name] = where
    }

    if (name == "mcr.microsoft.com/playwright" && tag != "v" playwright "-noble") {
      printf "check-versions: %s uses the Playwright image %s, but e2e/package.json has @playwright/test %s.\n", where, tag, playwright > "/dev/stderr"
      printf "  Make them the same version (image tag v%s-noble, with its digest).\n", playwright > "/dev/stderr"
      failed = 1
    }
    checked++
  }
  END {
    if (failed) exit 1
    if (!checked) { print "check-versions: found no FROM lines to check" > "/dev/stderr"; exit 1 }
    printf "check-versions: %d base image pins are digest-pinned and consistent; Playwright %s matches e2e/package.json\n", checked, playwright
  }
' Dockerfile docker/dev/*.Dockerfile
