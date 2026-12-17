#!/bin/sh
# Waits for the frontend to be scaffolded, installs dependencies into the named
# volume when the lockfile changes, then runs the Vite dev server.
set -e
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
