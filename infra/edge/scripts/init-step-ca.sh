#!/usr/bin/env bash
set -euo pipefail

EDGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "${EDGE_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${EDGE_DIR}/.env"
  set +a
fi

STATE_DIR="${EDGE_DIR}/state"
STEP_STATE_DIR="${STATE_DIR}/step"
ROOT_CA_DIR="${ROOT_CA_DIR:-/Users/dkennerknecht/Documents/CertificateGen/ca}"
ROOT_CA_CERT="${ROOT_CA_CERT:-${ROOT_CA_DIR}/localCA.crt}"
ROOT_CA_KEY="${ROOT_CA_KEY:-${ROOT_CA_DIR}/localCA.key}"
ROOT_CA_KEY_PASSWORD_FILE="${ROOT_CA_KEY_PASSWORD_FILE:-}"

STEP_CA_NAME="${STEP_CA_NAME:-Edge Local CA}"
STEP_CA_PROVISIONER_NAME="${STEP_CA_PROVISIONER_NAME:-admin}"
STEP_CA_URL="${STEP_CA_URL:-https://step-ca:9000}"
STEP_CA_PASSWORD_FILE="${STEP_CA_PASSWORD_FILE:-${STEP_STATE_DIR}/secrets/password.txt}"
STEP_CA_PROVISIONER_PASSWORD_FILE="${STEP_CA_PROVISIONER_PASSWORD_FILE:-${STEP_STATE_DIR}/secrets/provisioner-password.txt}"

mkdir -p "${STEP_STATE_DIR}/config" "${STEP_STATE_DIR}/certs" "${STEP_STATE_DIR}/secrets" "${STEP_STATE_DIR}/db"

if [[ ! -s "${ROOT_CA_CERT}" ]]; then
  echo "Root certificate not found: ${ROOT_CA_CERT}" >&2
  exit 1
fi
if [[ ! -s "${ROOT_CA_KEY}" ]]; then
  echo "Root private key not found: ${ROOT_CA_KEY}" >&2
  exit 1
fi

if [[ ! -s "${STEP_CA_PASSWORD_FILE}" ]]; then
  openssl rand -hex 24 > "${STEP_CA_PASSWORD_FILE}"
  chmod 600 "${STEP_CA_PASSWORD_FILE}"
fi
if [[ ! -s "${STEP_CA_PROVISIONER_PASSWORD_FILE}" ]]; then
  openssl rand -hex 24 > "${STEP_CA_PROVISIONER_PASSWORD_FILE}"
  chmod 600 "${STEP_CA_PROVISIONER_PASSWORD_FILE}"
fi

# step-ca container entrypoint expects this exact filename.
if [[ -s "${STEP_CA_PASSWORD_FILE}" ]]; then
  cp "${STEP_CA_PASSWORD_FILE}" "${STEP_STATE_DIR}/secrets/password"
  chmod 600 "${STEP_STATE_DIR}/secrets/password"
fi

if [[ -s "${STEP_STATE_DIR}/config/ca.json" ]]; then
  echo "step-ca already initialized: ${STEP_STATE_DIR}/config/ca.json"
  exit 0
fi

root_ca_filename="$(basename "${ROOT_CA_CERT}")"
root_ca_key_filename="$(basename "${ROOT_CA_KEY}")"

docker_mount_args=(
  run --rm
  -v "${STEP_STATE_DIR}:/home/step"
  -v "${ROOT_CA_DIR}:/ca:ro"
)

step_ca_init_args=(
  step ca init
  --name "${STEP_CA_NAME}"
  --deployment-type standalone
  --dns step-ca
  --address ":9000"
  --provisioner "${STEP_CA_PROVISIONER_NAME}"
  --password-file "/home/step/secrets/$(basename "${STEP_CA_PASSWORD_FILE}")"
  --provisioner-password-file "/home/step/secrets/$(basename "${STEP_CA_PROVISIONER_PASSWORD_FILE}")"
  --root "/ca/${root_ca_filename}"
  --key "/ca/${root_ca_key_filename}"
  --with-ca-url "${STEP_CA_URL}"
  --acme
)

if [[ -n "${ROOT_CA_KEY_PASSWORD_FILE}" ]]; then
  if [[ ! -s "${ROOT_CA_KEY_PASSWORD_FILE}" ]]; then
    echo "ROOT_CA_KEY_PASSWORD_FILE is set but file is missing: ${ROOT_CA_KEY_PASSWORD_FILE}" >&2
    exit 1
  fi
  docker_mount_args+=(
    -v "$(dirname "${ROOT_CA_KEY_PASSWORD_FILE}"):/ca-pass:ro"
  )
  step_ca_init_args+=(
    --key-password-file "/ca-pass/$(basename "${ROOT_CA_KEY_PASSWORD_FILE}")"
  )
fi

docker "${docker_mount_args[@]}" smallstep/step-ca:latest "${step_ca_init_args[@]}"

# Keep root CA offline: remove copied root key if present.
rm -f "${STEP_STATE_DIR}/secrets/root_ca_key"
chmod 600 "${STEP_STATE_DIR}/secrets/intermediate_ca_key"
cp "${STEP_CA_PASSWORD_FILE}" "${STEP_STATE_DIR}/secrets/password"
chmod 600 "${STEP_STATE_DIR}/secrets/password"
echo "step-ca initialized at ${STEP_STATE_DIR}"
