FROM node:22-bookworm-slim AS frontend-build
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/index.html frontend/tsconfig*.json frontend/vite.config.ts ./
COPY frontend/src ./src
RUN npm run build

FROM docker:28-cli AS docker-cli

FROM python:3.13-slim AS api
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_ENV=production
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --create-home codequest && mkdir /data && chown 10001:10001 /data
COPY backend/app ./app
COPY frontend/src/data/course.json /app/frontend/src/data/course.json
COPY --from=frontend-build /build/dist /app/frontend/dist
COPY deploy/entrypoint.py /app/entrypoint.py
ENV FRONTEND_DIST=/app/frontend/dist ACCOUNTS_DB=/data/accounts.sqlite3
USER 10001:10001
EXPOSE 8000
ENTRYPOINT ["python", "/app/entrypoint.py", "api"]

FROM python:3.13-slim AS worker
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_ENV=production RUNNER_RUNTIME=runsc
WORKDIR /app/execution-service
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY execution-service/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY execution-service/service.py ./
COPY deploy/entrypoint.py /app/entrypoint.py
EXPOSE 8001
ENTRYPOINT ["python", "/app/entrypoint.py", "worker"]
