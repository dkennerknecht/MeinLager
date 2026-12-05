#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
cd "${APP_ROOT}"

command -v docker >/dev/null 2>&1 || { echo "docker is required"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "docker compose is required"; exit 1; }

mkdir -p data/postgres data/uploads data/attachments data/backups

if [[ ! -f .env ]]; then
  echo ".env is required in ${APP_ROOT}"
  exit 1
fi

docker compose build
docker compose up -d
docker compose ps
