#!/bin/sh
# Waits for the frontend to be scaffolded, installs dependencies into the named
# volume when the lockfile changes, then runs the Vite dev server.
set -e

# The dependency folder must be its own volume. If it is not (a stale mount on
# the Docker Desktop VM backend), installing would write into the Windows folder.
if ! grep -q " /workspace/frontend/node_modules " /proc/self/mountinfo; then
  echo "frontend: /workspace/frontend/node_modules is not a volume mount."
  echo "frontend: run: docker compose -f compose.dev.yaml up -d --force-recreate"
  exit 1
fi

cd /workspace/frontend

if [ ! -f package.json ]; then
  echo "frontend: no package.json yet, waiting for the scaffold..."
  while [ ! -f package.json ]; do sleep 2; done
fi

stamp=node_modules/.lock-hash
want=$(cat package.json package-lock.json 2>/dev/null | sha256sum | cut -d' ' -f1)
if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$want" ]; then
  echo "frontend: installing dependencies..."
  npm ci 2>/dev/null || npm install
  echo "$want" > "$stamp"
fi

exec npm run dev -- --host 0.0.0.0 --port 5173
