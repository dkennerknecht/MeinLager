#!/usr/bin/env bash
set -euo pipefail

DB_HOST="${DB_HOST:-postgres}"
DB_PORT="${DB_PORT:-5432}"

until python - <<'PY'
import socket
import os
s = socket.socket()
s.settimeout(1)
s.connect((os.environ["DB_HOST"], int(os.environ["DB_PORT"])))
s.close()
PY
do
  echo "Waiting for PostgreSQL at ${DB_HOST}:${DB_PORT}..."
  sleep 1
done
