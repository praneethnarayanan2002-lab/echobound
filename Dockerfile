# ECHOBOUND: one image that builds the game and serves it with its server, from one address.
# Used by render.yaml; it runs anywhere that runs a container (Hugging Face Spaces, Fly, a VPS).

# 1. Build the game (the browser part).
FROM node:24-slim AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client/ ./
RUN npm run build

# 2. The server, with the built game copied beside it.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
WORKDIR /app
COPY server/requirements.txt server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server/ server/
COPY --from=client /app/client/dist client/dist
# Saves go in a folder of their own. On free hosts this folder is wiped when the service restarts.
RUN mkdir -p /app/data && useradd --create-home echobound && chown -R echobound /app/data
USER echobound
ENV DATABASE_PATH=/app/data/echobound.db STATIC_DIR=/app/client/dist
EXPOSE 8000
# The host's proxy terminates HTTPS; uvicorn trusts its forwarded headers.
CMD ["sh", "-c", "uvicorn server.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
