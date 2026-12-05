#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

schema="$(mktemp)"
generated="$(mktemp)"
trap 'rm -f "$schema" "$generated"' EXIT

PYTHONPATH=apps/api "${PYTHON_API:-python3}" -c \
  'import json; from app.main import app; print(json.dumps(app.openapi(), sort_keys=True))' > "$schema"
npm exec --workspace=apps/web -- openapi-typescript "$schema" --output "$generated"

target=packages/types/src/generated-api.ts
if [[ "${1:-}" == "--check" ]]; then
  diff -u "$target" "$generated"
else
  cp "$generated" "$target"
fi
