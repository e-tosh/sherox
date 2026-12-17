#!/bin/sh
# Container start: build DATABASE_URL from the POSTGRES_* values (unless given), migrate, then serve.
set -eu
if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="postgresql+psycopg://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432}/${POSTGRES_DB}"
fi
echo "-> database migrations"
alembic upgrade head
echo "-> starting on :8000 (workers: ${WEB_WORKERS:-2})"
# Host nginx is the only client (the port is bound to 127.0.0.1), so trust its X-Forwarded-* headers.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers "${WEB_WORKERS:-2}" --proxy-headers --forwarded-allow-ips '*'
