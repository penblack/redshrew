#!/bin/bash
# Local dev: Flask API on :5001 + Next.js on :3000 (Next proxies /api/* to Flask).
# One-time setup:  python3 -m venv .venv && .venv/bin/pip install -r ui/requirements.txt && (cd ui && npm install)
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"

(cd "$ROOT/ui/api/_lib" && FLASK_APP=app.py "$ROOT/.venv/bin/flask" run --host=127.0.0.1 --port=5001) &
BACKEND_PID=$!

(cd "$ROOT/ui" && npm run dev) &
FRONTEND_PID=$!

wait $BACKEND_PID $FRONTEND_PID
