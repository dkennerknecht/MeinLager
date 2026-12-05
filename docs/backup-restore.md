# Backup und Offline-Restore

## Taegliches Backup

Auf dem Docker-Host mit unveraendertem Compose-Projekt ausfuehren:

```sh
./infra/scripts/backup_daily.sh
```

Der Job verwendet den bereits laufenden API-Container, startet keine Dienste und
liefert bei Fehlern einen Exit-Code ungleich null. Beim Einrichten eines Timers
(z. B. systemd auf EliteDesk) den Exit-Code ueberwachen und einen verpassten
Lauf nachholen. Eine parallele Backup-Operation ist ein Fehler, kein Erfolg.
Die Admin-Seite kann weiterhin manuelle Backups erstellen und herunterladen.

Auf EliteDesk definieren `infra/systemd/meinlager-backup.service` und
`infra/systemd/meinlager-backup.timer` den taeglichen Lauf ab 03:15 Uhr
(Europe/Berlin, bis zu fuenf Minuten Jitter). Status und letzten Lauf mit
`systemctl list-timers meinlager-backup.timer` und
`journalctl -u meinlager-backup.service` pruefen. Optionale Host-Variablen
gehoeren nach `/etc/meinlager/backup.env`.

Lokale Archive liegen standardmaessig datiert unter `data/backups/YYYY/MM/DD/`.
Ein Snapshot wird erst nach vollstaendigem Schreiben, SHA-256-Berechnung und
Dateisynchronisierung veroeffentlicht. `BACKUP_RETENTION_DAYS` gilt fuer die
vorhandene lokale Snapshot-Retention, nicht fuer Kopien ausserhalb des Hosts.
Backups bei laufender Anwendung sind keine gemeinsame DB-/Dateisystem-
Momentaufnahme. Bei hoher Schreiblast besser ein ruhiges Zeitfenster waehlen;
ein Restore verweigert fehlende referenzierte Uploads.

Optional kann der Timer dem **Host-Skript** `BACKUP_OFFHOST_DIR` als
Umgebungsvariable uebergeben. Der Wert muss ein bereits existierendes,
beschreibbares, absolutes Verzeichnis auf einem vom Betreiber
eingerichteten Off-Host-Mount sein. Das Skript richtet weder einen Mount
noch Zugangsdaten ein. Bei systemd die Mount-Abhaengigkeit (z. B.
`RequiresMountsFor=`) konfigurieren, damit bei einem Mount-Ausfall nicht
versehentlich auf die lokale Platte kopiert wird. Die Option wird nicht aus der
Compose-`.env` geladen. Die Kopie wird erst nach SHA-256-Abgleich unter dem
endgueltigen Namen sichtbar; ein Kopierfehler laesst das lokale Backup intakt,
liefert aber einen Fehlerstatus fuer den Timer. Aufbewahrung, Zugriffsrechte
und Verschluesselung des Off-Host-Ziels sind separat zu betreiben.

## Inhalt

Das v1-Format ist unveraendert: ein TAR mit `db.dump` (PostgreSQL custom),
`uploads.tar` und `manifest.json` mit Groessen und SHA-256-Pruefsummen.
Neue Dumps enthalten keine Login-Sitzungsdaten; vorhandene Sitzungen aus
aelteren Archiven werden im Staging geloescht. Bestehende Benutzer muessen
sich nach einem Restore neu anmelden. Aeltere Archive mit wiederholten
Verzeichniseintraegen und identischen Dateien werden akzeptiert. Konflikte,
Links und Spezialdateien werden abgelehnt.

Uploads umfassen unter anderem Bilder und Trainingsbilder, die darin
gespeichert sind. Das separat gemountete `/data/ml` (die konfigurierten
`COUNT_ML_MODEL_PATH`- und `COUNT_ML_REPORTS_DIR`-Pfade) ist **nicht im
Snapshot** und wird beim Restore nicht veraendert. Das ML-Verzeichnis
separat sichern, vorzugsweise ausserhalb eines Trainingslaufs; bei einer
Wiederherstellung pruefen, ob Modell und Reports zum Datenstand passen.
Externe Konfiguration, Schluessel und sonstige Datentraeger gehoeren
ebenfalls nicht zum Snapshot.

## Wartungsfenster

Voraussetzungen: lokaler Docker-Host mit Python 3.9 oder neuer, Standard-Bind-Mounts
unter `./data`, dedizierte lokale Compose-PostgreSQL-Datenbank, aktualisiertes
API-Image mit kompatiblem PostgreSQL-Client und ausreichend freier Platz fuer
eine zweite Datenbank, die entpackten Uploads und temporaere Dateien.
Auf einem frischen Host zuerst die leere PostgreSQL-Zieldatenbank und die
Standard-Datenverzeichnisse bereitstellen. Nur eigene, vertrauenswuerdige
Dumps verwenden: ein PostgreSQL-Dump kann SQL-Code enthalten. Einen bekannten
SHA-256-Wert des Gesamtarchivs aus einem separaten, vertrauenswuerdigen
Kanal vergleichen, wenn vorhanden.

Vorab ein aktuelles Backup sichern, den Timer bzw. Deploy-Automatismen
anhalten und die Archivdatei ausserhalb von `data/uploads` bereitlegen.
Keine anderen Wartungsprozesse starten, bis der Restore abgeschlossen
oder aufgeloest ist.

```sh
docker compose stop web api
docker compose up -d --wait postgres
python3 infra/scripts/restore_backup.py --verify-only "$SNAPSHOT" --sha256 "$SNAPSHOT_SHA256"
python3 infra/scripts/restore_backup.py --confirm "$SNAPSHOT" --sha256 "$SNAPSHOT_SHA256"
```

`--sha256` ist optional; die Komponenten-Pruefsummen und -Groessen werden
immer geprueft. `--verify-only` spielt die Datenbank testweise in eine
separate DB ein, prueft Uploads und entfernt das Staging wieder. Es aendert
keine Live-Daten. `--confirm` wiederholt alle Pruefungen und tauscht danach
Datenbank und Uploads. PostgreSQL selbst bleibt fuer Staging und den
transaktionalen Namenswechsel erreichbar. Der HTTP-Restore ist nicht moeglich.
Der Befehl startet weder API noch Web.

Bei erfolgreichem Abschluss und einem Snapshot mit aelterer bekannter
Alembic-Revision, vor dem Neustart auf den Schema-Stand des API-Images migrieren:

```sh
docker compose run --rm --no-deps api alembic upgrade head
docker compose up -d api web
```

Anschliessend Anmeldung, einen Daten- und einen Upload-Aufruf pruefen und den
Timer wieder freigeben. PostgreSQL-Client 17 kann das bestehende Custom-Archiv
lesen; beim Laden auf PostgreSQL 16 wird nur die nicht unterstuetzte
`transaction_timeout`-Zeile aus dem generierten SQL-Prolog entfernt.
Jeder andere Importfehler bricht das Staging ab.

## Fehler und Rollback

Bei einem Fehler API und Web gestoppt lassen. Ein regulaer fehlgeschlagener
Wechsel setzt die Uploads zurueck und laesst die bisherige DB intakt.
Nach Abbruch, verlorenem Commit-Ack oder einem verbliebenen
`data/.restore-pending` zuerst:

```sh
python3 infra/scripts/restore_backup.py --recover
```

Die Recovery vergleicht die PostgreSQL-Datenbankidentitaet mit dem Journal.
Bei einem nicht bestaetigten Wechsel setzt sie die Uploads zurueck, sonst
schliesst sie einen bereits bestaetigten Wechsel ab. Schlaegt die Recovery fehl,
keine Dienste starten und weder das Journal noch Staging-Daten manuell
loeschen, bevor der Zustand geklaert ist.

Ein erfolgreicher Restore behaelt die vorherige Datenbank (gesperrt fuer
Verbindungen) und die vorherigen Uploads unter
`data/.restore-kept-*/previous-uploads`. Die genauen Namen meldet der
Wartungsbefehl. Diese Artefakte gehoeren zusammen und werden nicht automatisch
geloescht. Bis zur erfolgreichen Abnahme aufbewahren. Falls ein spaeterer
Rueckwechsel noetig wird, API und Web erneut stoppen und den zuvor erstellten
Snapshot mit demselben Wartungsablauf einspielen. Der Snapshot-Katalog in
der Datenbank folgt dem restaurierten Zeitpunkt; neuere TAR-Dateien koennen
weiterhin direkt unter `data/backups` liegen, auch wenn sie in der UI fehlen.
