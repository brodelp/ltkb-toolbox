#!/bin/sh
# Waits for the backend to be scaffolded, installs dependencies into the named
# volume when the lockfile changes, then runs uvicorn with a polling reloader.
set -e

# The dependency folder must be its own volume. If it is not (a stale mount on
# the Docker Desktop VM backend), installing would write into the Windows folder.
if ! grep -q " /opt/venv " /proc/self/mountinfo; then
  echo "backend: /opt/venv is not a volume mount."
  echo "backend: run: docker compose -f compose.dev.yaml up -d --force-recreate"
  exit 1
fi

cd /workspace/backend

if [ ! -f pyproject.toml ]; then
  echo "backend: no pyproject.toml yet, waiting for the scaffold..."
  while [ ! -f pyproject.toml ]; do sleep 2; done
fi

stamp=/opt/venv/.lock-hash
want=$(cat pyproject.toml uv.lock 2>/dev/null | sha256sum | cut -d' ' -f1)
if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$want" ]; then
  echo "backend: installing dependencies..."
  uv sync --frozen 2>/dev/null || uv sync
  echo "$want" > "$stamp"
fi

# Windows bind mounts do not deliver file-change events, so poll.
export WATCHFILES_FORCE_POLLING=true
exec uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
