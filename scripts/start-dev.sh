#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting ResQNet AI services..."
echo "  - Python AI Service : http://localhost:8000"
echo "  - Express Backend   : http://localhost:4000 (API Docs: http://localhost:4000/api/docs)"
echo "  - React Frontend    : http://localhost:5173"
echo ""

cleanup() {
  echo ""
  echo "Shutting down ResQNet AI services..."
  kill $(jobs -p) 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(cd "$ROOT_DIR/ai-service" && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000) &
(cd "$ROOT_DIR" && npm run dev:backend) &
(cd "$ROOT_DIR" && npm run dev:frontend) &

wait
