#!/bin/sh
set -eu

primary_domain="${CERTBOT_PRIMARY_DOMAIN:-meinlager.home}"
domains_csv="${CERTBOT_DOMAINS:-meinlager.home,api.meinlager.home,worklog.home}"
acme_directory_url="${ACME_DIRECTORY_URL:-https://step-ca:9000/acme/acme/directory}"
certbot_email="${CERTBOT_EMAIL:-admin@meinlager.home}"
acme_webroot="/var/www/certbot"
target_cert_dir="/etc/nginx/certs/current"

set -- certbot certonly \
  --non-interactive \
  --agree-tos \
  --email "${certbot_email}" \
  --server "${acme_directory_url}" \
  --webroot \
  --webroot-path "${acme_webroot}" \
  --preferred-challenges http \
  --cert-name "${primary_domain}" \
  --expand \
  --keep-until-expiring

old_ifs="$IFS"
IFS=","
for raw_domain in ${domains_csv}; do
  domain="$(echo "${raw_domain}" | tr -d '[:space:]')"
  if [ -n "${domain}" ]; then
    set -- "$@" -d "${domain}"
  fi
done
IFS="$old_ifs"

"$@"

live_dir="/etc/letsencrypt/live/${primary_domain}"
if [ ! -s "${live_dir}/fullchain.pem" ] || [ ! -s "${live_dir}/privkey.pem" ]; then
  echo "Issued certificate files not found in ${live_dir}" >&2
  exit 1
fi

mkdir -p "${target_cert_dir}"
cp "${live_dir}/fullchain.pem" "${target_cert_dir}/fullchain.pem.tmp"
cp "${live_dir}/privkey.pem" "${target_cert_dir}/privkey.pem.tmp"
chmod 600 "${target_cert_dir}/privkey.pem.tmp"
mv "${target_cert_dir}/fullchain.pem.tmp" "${target_cert_dir}/fullchain.pem"
mv "${target_cert_dir}/privkey.pem.tmp" "${target_cert_dir}/privkey.pem"
