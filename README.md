# MeinLager

MeinLager verwaltet Artikel, Lagerplaetze, Bestandsbewegungen, Reservierungen und Inventuren. CSV-Import und Foto-Zaehlvorschlaege ergaenzen die Lagerverwaltung.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind CSS, TanStack Query, React Hook Form, Zod
- Backend: FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL
- Auth: Cookie-Session, lokale Benutzer, vorbereitete OIDC-Integration
- Tests: pytest, Vitest, React Testing Library, Playwright

## Einstieg

1. `.env.example` nach `.env` kopieren, Datenbankpasswort und Session-Secret erzeugen und die URL der Datenbank eintragen.
2. Einen vorhandenen Edge-Stack verwenden oder den [Edge-Stack](infra/edge/README.md) einrichten.
3. `./infra/scripts/deploy.sh` baut die Images, fuehrt Migrationen aus und startet den Stack.
4. Bei einer leeren Datenbank ein temporaeres Admin-Passwort setzen und `make seed` ausfuehren.

PostgreSQL, Uploads, Backups und ML-Artefakte liegen unter `HOST_DATA_DIR` (Standard `./data`).

- [Architektur und Code-Einstieg](docs/architecture.md)
- [Betrieb und Deploy auf dem EliteDesk](docs/deployment.md)
- Fuer lokale Checks `uv` und die Node-/npm-Version aus `package.json` verwenden. `npm ci` installiert die Frontend-Abhaengigkeiten.
- `make test-api`, `make test-web` und `make lint` verwenden. CI prueft zusaetzlich PostgreSQL-Migrationen.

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

- [Unabhaengiger Edge-Stack (Nginx + step-ca)](infra/edge/README.md)
- [Deployment-Skript](infra/scripts/deploy.sh)
- [Backup und Wiederherstellung](docs/backup-restore.md)
- [Schnellerfassung mit dem iPhone](docs/schnellerfassung.md)

## Hinweise

- Bestaende werden nie direkt ueberschrieben.
- `current_stock` wird aus `stock_movements` aggregiert.
- AI Count liefert nur Vorschlaege und bucht nie automatisch.
- OpenCV-Count ist ohne API-Key moeglich: `AI_COUNT_PROVIDER=opencv`.

## Lokales ML-Training fuer Count

Ein lokales Trainings-Setup (YOLO) liegt unter:

- [apps/api/ml/README.md](apps/api/ml/README.md)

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
