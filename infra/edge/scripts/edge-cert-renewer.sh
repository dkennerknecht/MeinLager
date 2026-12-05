#!/bin/sh
set -eu

interval_seconds="${RENEW_INTERVAL_SECONDS:-43200}"

run_once() {
  /bin/sh /scripts/issue-or-renew.sh
}

if [ "${ONE_SHOT:-0}" = "1" ]; then
  run_once
  exit 0
fi

while true; do
  if ! run_once; then
    echo "Certificate issue/renew failed. Retrying in 300 seconds." >&2
    sleep 300
    continue
  fi
  sleep "${interval_seconds}"
done
