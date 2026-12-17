#!/usr/bin/env bash
# Pull the latest code and roll it out. Run from anywhere:  bash backend/deploy/deploy.sh
#   PostgreSQL : Docker (compose.yaml, service "db", 127.0.0.1:5433), started with sudo
#   App        : pm2 process "sherox-servey" (backend/deploy/ecosystem.config.cjs), runs as you, port 8020
# Needs: git, python3 + python3-venv, Node 20.19+/22.12+, pm2, Docker, and backend/.env filled in.
# Only touches this project: never other containers, pm2 processes, images or volumes on the server.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

[ -f backend/.env ] || { echo "backend/.env is missing: cp backend/.env.example backend/.env and fill it in"; exit 1; }
grep -qE '^POSTGRES_PASSWORD=change-me$' backend/.env && { echo "Set POSTGRES_PASSWORD in backend/.env first"; exit 1; }
grep -qE '^ENV=prod' backend/.env || echo "warning: ENV is not prod in backend/.env"

val() { grep -E "^$1=" backend/.env | tail -1 | cut -d= -f2- || true; }
PORT="$(val APP_PORT)"; PORT="${PORT:-8020}"
DBPORT="$(val DB_PORT)"; DBPORT="${DBPORT:-5433}"
BASE="$(val BASE_PATH)"; BASE="${BASE:-/servey-play}"

export DB_PORT="$DBPORT"
if docker info >/dev/null 2>&1; then dc() { docker compose "$@"; }; else dc() { sudo env DB_PORT="$DBPORT" docker compose "$@"; }; fi

echo "-> pulling"
git pull --ff-only

echo "-> database (Docker, 127.0.0.1:${DBPORT})"
dc up -d --wait db

echo "-> backend: venv + dependencies + migrations"
cd "$ROOT/backend"
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
.venv/bin/alembic upgrade head

echo "-> frontend: build for ${BASE}"
cd "$ROOT/frontend"
npm ci --no-audit --no-fund --loglevel=error
BASE_PATH="$BASE" npm run build

echo "-> pm2"
cd "$ROOT"
pm2 startOrReload backend/deploy/ecosystem.config.cjs --update-env
pm2 save >/dev/null

echo "-> waiting for the app"
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT}${BASE}/healthz" >/dev/null 2>&1; then
    echo "   up: http://127.0.0.1:${PORT}${BASE}/"
    pm2 status sherox-servey
    exit 0
  fi
  sleep 2
done
echo "App did not come up. Last log lines:"
pm2 logs sherox-servey --lines 60 --nostream
exit 1
