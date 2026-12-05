#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

cd "${REPO_ROOT}"

# Exec cannot bring a stopped stack back up during restore maintenance.
if [[ -z "${BACKUP_OFFHOST_DIR:-}" ]]; then
    exec docker compose exec -T api python -m app.scripts.backup_daily
fi

result="$(docker compose exec -T api python -m app.scripts.backup_daily --machine-readable)"
IFS=$'\t' read -r relative_path expected_sha <<< "${result}"
if [[ ! "${relative_path}" =~ ^[0-9]{4}/[0-9]{2}/[0-9]{2}/snapshot_[0-9_]+_scheduled_[a-f0-9]{8}\.tar$ ||
      ! "${expected_sha}" =~ ^[a-f0-9]{64}$ ]]; then
    echo "Local backup did not report a valid artifact path and checksum." >&2
    exit 1
fi
printf 'Local backup: %s sha256=%s\n' "${relative_path}" "${expected_sha}"
if [[ "${BACKUP_OFFHOST_DIR}" != /* || ! -d "${BACKUP_OFFHOST_DIR}" || ! -w "${BACKUP_OFFHOST_DIR}" ]]; then
    echo "Local backup succeeded, but BACKUP_OFFHOST_DIR must be an existing writable absolute directory." >&2
    exit 1
fi

umask 077
name="${relative_path##*/}"
temporary="$(mktemp "${BACKUP_OFFHOST_DIR}/.${name}.XXXXXX")"
trap 'rm -f -- "${temporary}"' EXIT
docker compose exec -T api sh -c 'cat -- "${BACKUP_DIR:-/data/backups}/$1"' sh "${relative_path}" > "${temporary}"
if command -v sha256sum >/dev/null 2>&1; then
    sha="$(sha256sum < "${temporary}")"
else
    sha="$(shasum -a 256 < "${temporary}")"
fi
if [[ "${sha%% *}" != "${expected_sha}" ]]; then
    echo "Local backup succeeded, but the off-host copy failed checksum verification." >&2
    exit 1
fi
mv -f -- "${temporary}" "${BACKUP_OFFHOST_DIR}/${name}"
printf 'Off-host copy verified: %s\n' "${BACKUP_OFFHOST_DIR}/${name}"
