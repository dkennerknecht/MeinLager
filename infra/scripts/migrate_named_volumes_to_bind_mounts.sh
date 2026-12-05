#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
cd "${APP_ROOT}"

command -v docker >/dev/null 2>&1 || { echo "docker is required"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "docker compose is required"; exit 1; }

HOST_DATA_DIR="${HOST_DATA_DIR:-./data}"
if [[ "${HOST_DATA_DIR}" = /* ]]; then
  HOST_DATA_DIR_ABS="${HOST_DATA_DIR}"
else
  HOST_DATA_DIR_ABS="${APP_ROOT}/${HOST_DATA_DIR#./}"
fi

TARGET_POSTGRES_DIR="${HOST_DATA_DIR_ABS}/postgres"
TARGET_UPLOADS_DIR="${HOST_DATA_DIR_ABS}/uploads"
TARGET_BACKUPS_DIR="${HOST_DATA_DIR_ABS}/backups"

FORCE_OVERWRITE="${FORCE_OVERWRITE:-0}"
IMAGE="${MIGRATION_HELPER_IMAGE:-alpine:3.20}"
TIMESTAMP="$(date +"%Y%m%d-%H%M%S")"
MIGRATION_BACKUP_DIR="${HOST_DATA_DIR_ABS}/_migration_backups/${TIMESTAMP}"

mkdir -p "${TARGET_POSTGRES_DIR}" "${TARGET_UPLOADS_DIR}" "${TARGET_BACKUPS_DIR}" "${MIGRATION_BACKUP_DIR}"

resolve_volume_name() {
  local logical_name="$1"
  local override_name="$2"
  local override_value="${!override_name:-}"

  if [[ -n "${override_value}" ]]; then
    if docker volume inspect "${override_value}" >/dev/null 2>&1; then
      printf "%s\n" "${override_value}"
      return 0
    fi
    echo "Configured override ${override_name}='${override_value}' does not exist."
    return 1
  fi

  if docker volume inspect "${logical_name}" >/dev/null 2>&1; then
    printf "%s\n" "${logical_name}"
    return 0
  fi

  local candidates=()
  local candidate
  while IFS= read -r candidate; do
    [[ -n "${candidate}" ]] || continue
    candidates+=("${candidate}")
  done < <(docker volume ls --format '{{.Name}}' | awk -v logical_name="${logical_name}" '$0 == logical_name || $0 ~ ("_" logical_name "$")')

  if [[ ${#candidates[@]} -eq 0 ]]; then
    return 1
  fi

  if [[ ${#candidates[@]} -eq 1 ]]; then
    printf "%s\n" "${candidates[0]}"
    return 0
  fi

  local default_project_name
  default_project_name="$(basename "${APP_ROOT}" | tr '[:upper:]' '[:lower:]')"
  local project_name="${COMPOSE_PROJECT_NAME:-${default_project_name}}"
  local preferred="${project_name}_${logical_name}"
  for candidate in "${candidates[@]}"; do
    if [[ "${candidate}" == "${preferred}" ]]; then
      printf "%s\n" "${candidate}"
      return 0
    fi
  done

  echo "Found multiple source volumes for '${logical_name}': ${candidates[*]}"
  echo "Set ${override_name}=<exact-volume-name> and rerun."
  return 1
}

target_dir_has_content() {
  local target_dir="$1"
  find "${target_dir}" -mindepth 1 -print -quit | grep -q .
}

snapshot_bind_dir() {
  local target_dir="$1"
  local snapshot_name="$2"
  docker run --rm \
    -v "${target_dir}:/from:ro" \
    -v "${MIGRATION_BACKUP_DIR}:/backup" \
    "${IMAGE}" \
    sh -c "cd /from && tar czf /backup/${snapshot_name}.tar.gz ."
}

assert_target_dir_safe() {
  local target_dir="$1"
  local snapshot_name="$2"

  if ! target_dir_has_content "${target_dir}"; then
    return 0
  fi

  if [[ "${FORCE_OVERWRITE}" != "1" ]]; then
    echo "Target '${target_dir}' is not empty. Aborting to avoid overwrite."
    echo "Use FORCE_OVERWRITE=1 only if you intentionally want to merge data into it."
    exit 1
  fi

  echo "FORCE_OVERWRITE=1 set, snapshotting current bind dir '${target_dir}'."
  snapshot_bind_dir "${target_dir}" "bind-${snapshot_name}-before-overwrite"

  echo "Clearing existing content in '${target_dir}' before restore."
  find "${target_dir}" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
}

snapshot_volume() {
  local volume_name="$1"
  local snapshot_name="$2"
  docker run --rm \
    -v "${volume_name}:/from:ro" \
    -v "${MIGRATION_BACKUP_DIR}:/backup" \
    "${IMAGE}" \
    sh -c "cd /from && tar czf /backup/${snapshot_name}.tar.gz ."
}

copy_volume_to_bind_dir() {
  local volume_name="$1"
  local target_dir="$2"
  docker run --rm \
    -v "${volume_name}:/from:ro" \
    -v "${target_dir}:/to" \
    "${IMAGE}" \
    sh -c "cd /from && tar cf - . | tar xpf - -C /to"
}

migrate_one() {
  local logical_name="$1"
  local target_dir="$2"
  local override_name="$3"
  local snapshot_name="$4"

  local source_volume
  if ! source_volume="$(resolve_volume_name "${logical_name}" "${override_name}")"; then
    echo "No source volume found for '${logical_name}' (override: ${override_name}). Skipping."
    return 0
  fi

  assert_target_dir_safe "${target_dir}" "${snapshot_name}"

  echo "Snapshot '${source_volume}' -> '${MIGRATION_BACKUP_DIR}/${snapshot_name}.tar.gz'"
  snapshot_volume "${source_volume}" "${snapshot_name}"

  echo "Copy '${source_volume}' -> '${target_dir}'"
  copy_volume_to_bind_dir "${source_volume}" "${target_dir}"
}

echo "Stopping main stack to keep data consistent during migration..."
docker compose down

echo "Migrating named Docker volumes to bind mounts under '${HOST_DATA_DIR_ABS}'..."
migrate_one "meinlager-postgres-data" "${TARGET_POSTGRES_DIR}" "SOURCE_POSTGRES_VOLUME" "postgres"
migrate_one "meinlager-uploads" "${TARGET_UPLOADS_DIR}" "SOURCE_UPLOADS_VOLUME" "uploads"
migrate_one "meinlager-backups" "${TARGET_BACKUPS_DIR}" "SOURCE_BACKUPS_VOLUME" "backups"

cat > "${MIGRATION_BACKUP_DIR}/README.txt" <<EOF
Named-volume migration snapshot

Created at: ${TIMESTAMP}
Project root: ${APP_ROOT}
Target bind root: ${HOST_DATA_DIR_ABS}

Snapshots:
- postgres.tar.gz
- uploads.tar.gz
- backups.tar.gz
EOF

echo "Starting stack with bind mounts..."
docker compose up -d

echo "Done."
echo "Bind data root: ${HOST_DATA_DIR_ABS}"
echo "Migration snapshots: ${MIGRATION_BACKUP_DIR}"
echo "Verify app behavior. Remove old named volumes manually only after verification."
