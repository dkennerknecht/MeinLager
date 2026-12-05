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
CERT_DIR="${STATE_DIR}/nginx/certs/current"
CERTBOT_DOMAINS="${CERTBOT_DOMAINS:-meinlager.home,api.meinlager.home,worklog.home}"
CERTBOT_PRIMARY_DOMAIN="${CERTBOT_PRIMARY_DOMAIN:-meinlager.home}"
COMPOSE_FILE="${EDGE_DIR}/docker-compose.yml"

mkdir -p "${STATE_DIR}/acme" "${STATE_DIR}/acme-webroot" "${STATE_DIR}/nginx/logs" "${CERT_DIR}" "${STATE_DIR}/step"

"${EDGE_DIR}/scripts/init-step-ca.sh"

if ! docker network inspect edge >/dev/null 2>&1; then
  docker network create edge >/dev/null
  echo "Created docker network: edge"
fi

if [[ ! -s "${CERT_DIR}/fullchain.pem" || ! -s "${CERT_DIR}/privkey.pem" ]]; then
  san_list=""
  old_ifs="$IFS"
  IFS=","
  for raw_domain in ${CERTBOT_DOMAINS}; do
    domain="$(echo "${raw_domain}" | tr -d '[:space:]')"
    if [[ -n "${domain}" ]]; then
      if [[ -n "${san_list}" ]]; then
        san_list="${san_list},"
      fi
      san_list="${san_list}DNS:${domain}"
    fi
  done
  IFS="$old_ifs"

  openssl req \
    -x509 \
    -newkey rsa:2048 \
    -nodes \
    -days 7 \
    -subj "/CN=${CERTBOT_PRIMARY_DOMAIN}" \
    -addext "subjectAltName=${san_list}" \
    -keyout "${CERT_DIR}/privkey.pem" \
    -out "${CERT_DIR}/fullchain.pem"
  chmod 600 "${CERT_DIR}/privkey.pem"
  echo "Created temporary bootstrap certificate at ${CERT_DIR}"
fi

docker compose -f "${COMPOSE_FILE}" up -d step-ca nginx

if ! docker compose -f "${COMPOSE_FILE}" run --rm -e ONE_SHOT=1 cert-renewer; then
  echo "Initial ACME issuance failed. Check DNS records and retry: make edge-cert-renew" >&2
fi

docker compose -f "${COMPOSE_FILE}" up -d cert-renewer

echo "Edge stack is up. Configure UniFi DNS: meinlager.home, api.meinlager.home, worklog.home -> host IP."
