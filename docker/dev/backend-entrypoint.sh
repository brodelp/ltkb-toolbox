#!/bin/sh
# Waits for the backend to be scaffolded, installs dependencies into the named
# volume when the lockfile changes, then runs uvicorn with a polling reloader.
set -e
cd /workspace/backend

if [ ! -f pyproject.toml ]; then
  echo "backend: no pyproject.toml yet, waiting for the scaffold..."
  while [ ! -f pyproject.toml ]; do sleep 2; done
fi

stamp=.venv/.lock-hash
want=$(cat pyproject.toml uv.lock 2>/dev/null | sha256sum | cut -d' ' -f1)
if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$want" ]; then
  echo "backend: installing dependencies..."
  uv sync --frozen 2>/dev/null || uv sync
  echo "$want" > "$stamp"
fi

# Windows bind mounts do not deliver file-change events, so poll.
export WATCHFILES_FORCE_POLLING=true
exec uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
