# Edge Proxy Stack (Nginx + step-ca)

Dieser Stack laeuft bewusst **unabhaengig von MeinLager und WorkLog**.
Er terminiert TLS und routet host-basiert:

- `meinlager.home` -> `meinlager-web` (+ `/api`, `/uploads` -> `meinlager-api`)
- `api.meinlager.home` -> `meinlager-api`
- `worklog.home` -> `worklog-app`

## Voraussetzungen

- Docker + Docker Compose
- Lokale Root-CA unter:
  - `/Users/dkennerknecht/Documents/CertificateGen/ca/localCA.crt`
  - `/Users/dkennerknecht/Documents/CertificateGen/ca/localCA.key`
- UniFi DNS A-Records:
  - `meinlager.home`
  - `api.meinlager.home`
  - `worklog.home`
  - jeweils auf die Host-IP des Docker-Hosts

## Start

1. Optional: `cp infra/edge/.env.example infra/edge/.env` und Werte anpassen.
2. `make edge-bootstrap`

Der Bootstrap:

- initialisiert `step-ca` mit deiner Root-CA (Intermediate online, Root bleibt offline),
- erzeugt ein temporaeres Bootstrap-Zertifikat fuer Nginx,
- startet `step-ca` + `nginx`,
- fuehrt initiale ACME-Ausstellung aus,
- startet den `cert-renewer`.

## Betrieb

- Stack starten: `make edge-up`
- Stack stoppen: `make edge-down`
- Logs: `make edge-logs`
- Einmaliges manuelles Renew (Fallback): `make edge-cert-renew`

## Hinweise

- HTTP auf Port 80 wird immer auf HTTPS umgeleitet.
- Zertifikate gelten fuer die konfigurierten Domainnamen.
- Direkte Projekt-Ports sind nur localhost-gebunden (Debug), nicht im LAN exposed.
