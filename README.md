# MeinLager

MeinLager ist ein produktionsfähiges Monorepo fuer Lagerverwaltung mit FastAPI, Next.js und PostgreSQL. Die Anwendung bildet Artikel, Bestandsbewegungen, Reservierungen, Inventuren, Attribut-Sets, Kataloge, CSV-Import/Export und AI-Zaehlvorschlaege auf einer konsistenten Architektur ab.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind CSS, TanStack Query, React Hook Form, Zod
- Backend: FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL
- Auth: Cookie-Session, lokale Benutzer, vorbereitete OIDC-Integration
- Tests: pytest, Vitest, React Testing Library, Playwright

## Lokal starten

1. `.env.example` nach `.env` kopieren und Werte anpassen.
2. `docker compose build`
3. `docker compose up -d`
4. Migrationen: `make migrate`
5. Seeds: `make seed`

Bei frischer Umgebung werden Daten unter `./data` als Bind-Mounts abgelegt (`postgres`, `uploads`, `backups`).

## Standard-Ports (Debug)

- Web: `http://localhost:3000` (localhost-only binding)
- API: `http://localhost:8000` (localhost-only binding)
- Health: `http://localhost:8000/health`

## ENV

Wichtige Variablen:

- `DATABASE_URL`
- `SESSION_SECRET`
- `APP_BASE_URL`
- `API_BASE_URL`
- `HOST_DATA_DIR` (optional, Default: `./data`)
- `UPLOAD_DIR`
- `BACKUP_DIR`
- `BACKUP_RETENTION_DAYS`
- `MAX_UPLOAD_SIZE_MB`
- `AI_COUNT_PROVIDER` (`openai` oder `opencv`)
- `OPENAI_API_KEY`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

## Migrationen und Seeds

- Migrationen ausfuehren: `make migrate`
- Neue Migration erstellen: `make makemigration name=...`
- Seed-Daten laden: `make seed`

Wenn `ADMIN_EMAIL` und `ADMIN_PASSWORD` gesetzt sind, legt der Seed einen Admin-Benutzer an.

## Named Volumes zu Bind-Mounts migrieren

Falls du zuvor Named Volumes im Hauptstack genutzt hast, migriere mit:

1. `make migrate-bind-mounts`

Das Skript:

- stoppt den Hauptstack (`docker compose down`)
- erstellt Snapshot-Backups der alten Volumes unter `data/_migration_backups/<timestamp>/`
- kopiert Daten nach `data/postgres`, `data/uploads`, `data/backups`
- startet den Stack wieder (`docker compose up -d`)

Sicherheitsverhalten:

- Wenn ein Zielordner bereits Daten enthaelt, wird abgebrochen (kein stilles Ueberschreiben).
- Mit `FORCE_OVERWRITE=1 make migrate-bind-mounts` werden nicht-leere Ziele zuerst als Zusatz-Snapshot gesichert und dann sauber ueberschrieben.
- Alte Named Volumes erst loeschen, wenn die Anwendung nach der Migration geprueft wurde.

## Deployment

- Unabhaengiger Edge-Stack (Nginx + step-ca): [infra/edge/README.md](/Users/dkennerknecht/MeinLager/infra/edge/README.md)
- Legacy Nginx-Konfiguration: [infra/docker/nginx/meinlager.conf](/Users/dkennerknecht/MeinLager/infra/docker/nginx/meinlager.conf)
- Deployment-Skript: [infra/scripts/deploy.sh](/Users/dkennerknecht/MeinLager/infra/scripts/deploy.sh)
- Bootstrap-Skript: [infra/scripts/bootstrap.sh](/Users/dkennerknecht/MeinLager/infra/scripts/bootstrap.sh)
- Daily-Backup-Skript (Cron): [infra/scripts/backup_daily.sh](/Users/dkennerknecht/MeinLager/infra/scripts/backup_daily.sh)

## Hinweise

- Bestaende werden nie direkt ueberschrieben.
- `current_stock` wird aus `stock_movements` aggregiert.
- AI Count liefert nur Vorschlaege und bucht nie automatisch.
- OpenCV-Count ist ohne API-Key moeglich: `AI_COUNT_PROVIDER=opencv`.

## Lokales ML-Training fuer Count

Ein lokales Trainings-Setup (YOLO) liegt unter:

- [apps/api/ml/README.md](/Users/dkennerknecht/MeinLager/apps/api/ml/README.md)

Schnellstart:

1. `make ml-install`
2. Bilder in `apps/api/ml/datasets/meinlager-items/images/...` ablegen
3. `make ml-annotate`
4. `make ml-train`
5. `make ml-eval WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt`
6. `make ml-export WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt`

Count-ML ohne Bounding-Boxes:

1. `make ml-count-csv IMAGE_DIR=/abs/path COUNT=22 GLOB="IMG_84*.HEIC.jpg" OUT=apps/api/ml/config/count_dataset.local.csv`
2. `make ml-count-train DATASET_CSV=apps/api/ml/config/count_dataset.local.csv MODEL_OUT=apps/api/ml/models/count-regressor.pkl`
3. `make ml-count-benchmark DATASET_CSV=apps/api/ml/config/count_dataset.local.csv MODEL=apps/api/ml/models/count-regressor.pkl`
