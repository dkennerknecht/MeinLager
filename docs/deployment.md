# MeinLager Deployment

Auf dem EliteDesk liegt der Git-Checkout unter `/srv/meinlager`. Der gemeinsame Nginx-/step-ca-Stack liegt unter `/srv/edge`. Beide sind ueber das externe Docker-Netz `edge` verbunden. Die Debug-Ports bleiben an Loopback gebunden.

1. Aenderungen in Git erfassen und die CI-Pruefungen abwarten. Die Server-Arbeitskopie kann ueber ihren Repo-Deploy-Key pushen.
2. Vor Schema-Aenderungen ein Backup erstellen und pruefen. Das Deployment benoetigt ein kurzes Wartungsfenster.
3. Im Checkout `./infra/scripts/deploy.sh` ausfuehren. Das Skript baut die Images bei laufender Anwendung, stoppt Web und API fuer die Migration und wartet nach dem Neustart auf die Healthchecks. Bei einem Migrationsfehler bleiben Web und API gestoppt.
4. `https://meinlager.home/login` und `https://api.meinlager.home/health` pruefen. `/ready` am API-Debug-Port prueft auch PostgreSQL.

In Produktion `ENVIRONMENT=production` und `SESSION_COOKIE_SECURE=true` setzen. `.env` bleibt auf dem Server. Daten, Uploads, Backups und Modelle liegen unter `HOST_DATA_DIR`. Modelle und Trainingsberichte liegen im Container unter `/data/ml`. Bestehende Artefakte vor der Umstellung dorthin kopieren.

Bei fehlgeschlagener Migration die Logs und den Alembic-Stand pruefen. Ein Code-Rollback setzt ein kompatibles Datenbankschema voraus. Bei inkompatiblen Aenderungen den vor dem Deploy gesicherten Stand im Wartungsfenster wiederherstellen (siehe [Backup und Wiederherstellung](backup-restore.md)).
