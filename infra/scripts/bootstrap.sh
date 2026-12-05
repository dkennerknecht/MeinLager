#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/meinlager}"
DATA_ROOT="${DATA_ROOT:-${APP_ROOT}/data}"

mkdir -p "${APP_ROOT}" "${DATA_ROOT}/postgres" "${DATA_ROOT}/uploads" "${DATA_ROOT}/attachments" "${DATA_ROOT}/backups"
chmod -R 755 "${DATA_ROOT}"

if [[ ! -f "${APP_ROOT}/.env" ]]; then
  echo "No .env found at ${APP_ROOT}/.env"
  echo "Copy .env.example to ${APP_ROOT}/.env before deploy."
fi

echo "MeinLager bootstrap completed."
