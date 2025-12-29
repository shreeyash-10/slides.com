#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backend_dir="$ROOT_DIR/backend"
frontend_dir="$ROOT_DIR/front-end"

if [[ ! -d "$backend_dir" || ! -d "$frontend_dir" ]]; then
  echo "Expected backend and front-end directories under $ROOT_DIR"
  exit 1
fi

if [[ ! -x "$backend_dir/.venv/bin/uvicorn" ]]; then
  echo "Backend venv or uvicorn missing. Create it with:"
  echo "  cd $backend_dir && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt"
  exit 1
fi

if [[ ! -d "$frontend_dir/node_modules" ]]; then
  echo "Frontend dependencies missing. Install them with:"
  echo "  cd $frontend_dir && npm install"
  exit 1
fi

echo "Starting backend (FastAPI)..."
( cd "$backend_dir" && "$backend_dir/.venv/bin/uvicorn" app.main:app --reload ) &
backend_pid=$!

echo "Starting frontend (Next.js)..."
( cd "$frontend_dir" && npm run dev ) &
frontend_pid=$!

trap 'echo "Stopping..."; kill $backend_pid $frontend_pid' INT TERM
wait $backend_pid $frontend_pid
