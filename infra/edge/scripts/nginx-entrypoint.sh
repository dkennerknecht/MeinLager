#!/bin/sh
set -eu

cert_dir="/etc/nginx/certs/current"
fullchain_path="${cert_dir}/fullchain.pem"
privkey_path="${cert_dir}/privkey.pem"
check_interval="${NGINX_CERT_CHECK_INTERVAL_SECONDS:-30}"

mkdir -p "${cert_dir}"

if [ ! -s "${fullchain_path}" ] || [ ! -s "${privkey_path}" ]; then
  echo "Missing TLS certificate files in ${cert_dir}. Run infra/edge/scripts/bootstrap.sh first." >&2
  exit 1
fi

(
  last_hash=""
  while true; do
    if [ -s "${fullchain_path}" ] && [ -s "${privkey_path}" ]; then
      next_hash="$(sha256sum "${fullchain_path}" "${privkey_path}" | sha256sum | awk '{print $1}')"
      if [ -n "${last_hash}" ] && [ "${next_hash}" != "${last_hash}" ]; then
        nginx -s reload || true
      fi
      last_hash="${next_hash}"
    fi
    sleep "${check_interval}"
  done
) &

exec nginx -g "daemon off;"
