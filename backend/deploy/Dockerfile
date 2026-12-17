# Movement Twin — one image: the built game + dashboard + the FastAPI app that serves them.
# Built by compose.yaml at the repo root:  docker compose up -d --build
# Build context = the repo root (the frontend build reads backend/survey). .dockerignore keeps .env out.

# ---------- 1. frontend ----------
FROM node:22-bookworm-slim AS web
WORKDIR /src
ARG BASE_PATH=/servey-play
ENV BASE_PATH=${BASE_PATH}
COPY frontend/package.json frontend/package-lock.json frontend/
RUN cd frontend && npm ci --no-audit --no-fund
COPY backend/survey backend/survey
COPY frontend frontend
RUN cd frontend && npm run build

# ---------- 2. app ----------
FROM python:3.12-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/ /app/backend/
COPY --from=web /src/frontend/dist /app/frontend/dist
RUN chmod +x /app/backend/deploy/docker-entrypoint.sh \
    && useradd --system --uid 10001 --home /app app && chown -R app /app
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=4)" || exit 1
ENTRYPOINT ["/app/backend/deploy/docker-entrypoint.sh"]
