# AGENTS

Dieses Dokument ist die kurze Betriebs- und Codebase-Orientierung fuer Agents im Projekt **MeinLager**.

## Projekt-Scope

- Monorepo:
  - Backend: `apps/api` (FastAPI + SQLAlchemy + Alembic)
  - Frontend: `apps/web` (Next.js App Router)
- Lokaler Hauptstart:
  - `docker compose build`
  - `docker compose up -d`
  - `make migrate`

## Wichtiger Infrastruktur-Hinweis: Edge-Stack

Es gibt einen **separaten Edge-Stack** fuer Routing und TLS, der bewusst nicht Teil des normalen Projekt-Compose ist.

- Pfad: `infra/edge/`
- Compose: `infra/edge/docker-compose.yml`
- Dienste:
  - `edge-nginx` (Ports `80/443`)
  - `edge-step-ca`
  - `edge-cert-renewer`
- Netzwerk: externes Docker-Netz `edge`
- Doku: `infra/edge/README.md`

### Routing ueber Edge

- `meinlager.home` -> `meinlager-web` (+ `/api`, `/uploads` -> `meinlager-api`)
- `api.meinlager.home` -> `meinlager-api`
- `worklog.home` -> `worklog-app` (aus separatem WorkLog-Projekt)

### Edge-Befehle (im MeinLager-Repo)

- Bootstrap komplett: `make edge-bootstrap`
- Start: `make edge-up`
- Stop: `make edge-down`
- Logs: `make edge-logs`
- Cert-Renew one-shot: `make edge-cert-renew`

## Netzwerk- und Port-Modell

- Debug-Ports der App sind localhost-only:
  - Web: `127.0.0.1:3000`
  - API: `127.0.0.1:8000`
- LAN-Zugriff soll ueber Edge-Domains laufen, nicht ueber Direktports.
- Bei Domain-Tests lokal:
  - `curl --resolve <host>:443:127.0.0.1 https://<host> ...`

## Auth/Login-Hinweis

- Session laeuft Cookie-basiert (`meinlager_session`).
- Bei Login-Problemen nach Config-Aenderungen zuerst sicherstellen, dass aktuelle Images laufen:
  - `docker compose build api web`
  - `docker compose up -d`

## Do/Don't fuer Agents

- Keine Infrastruktur-Annahmen ohne Check gegen `infra/edge/*`.
- Keine Direktport-Freigaben ins LAN einbauen.
- Fuer HTTPS-/Routing-Themen immer beide Stacks pruefen:
  - Projekt-Stack (`docker compose ps`)
  - Edge-Stack (`docker compose -f infra/edge/docker-compose.yml ps`)
