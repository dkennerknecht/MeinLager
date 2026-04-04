# MeinLager Deployment

Lokal:

1. `.env.example` nach `.env`
2. `docker compose build`
3. `docker compose up -d`
4. `make migrate`
5. `make seed`

vServer:

- Nginx-Beispiel: `infra/docker/nginx/meinlager.conf`
- Bootstrap: `infra/scripts/bootstrap.sh`
- Deploy: `infra/scripts/deploy.sh`

Persistente Daten:

- PostgreSQL-Daten
- Uploads
- Attachments / Backups
