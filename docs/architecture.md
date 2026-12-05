# MeinLager Architektur

MeinLager ist als Monorepo mit zwei Hauptanwendungen aufgebaut:

- `apps/api`: FastAPI, SQLAlchemy 2, Alembic, PostgreSQL
- `apps/web`: Next.js App Router, TypeScript, Tailwind, TanStack Query

Leitlinien:

- Router enthalten keine Geschaeftslogik
- Mutationen laufen ueber `services/`
- Externe Systeme sind in `integrations/` gekapselt
- ORM-Modelle werden nie direkt als API-Responses ausgeliefert
- Bestaende entstehen nur aus `stock_movements`
- Attribut-Sets steuern Item-Zusatzattribute zentral

Storage ist hierarchisch modelliert als Location -> Shelf -> Drawer -> Bin. Item-Zuweisungen bleiben optional, damit mobile Werkzeuge oder noch nicht einsortierte Ware sauber abbildbar sind.

Den Einstieg fuer eine konkrete Funktion bildet der Router unter `apps/api/app/routers`. HTTP-Schemas liegen unter `schemas`, Schreibregeln in `services` und SQL-Abfragen in `repositories`. Schema-Aenderungen gehoeren in Alembic-Migrationen. Mengen und Geldwerte bleiben im Backend exakt, sofern sie fachlich als Dezimalwerte definiert sind.

Im Frontend verbinden Dateien unter `src/app` Routing, Abfragen und Ansichten. Fachliche Komponenten, Query-Hooks und HTTP-Aufrufe liegen unter `src/features`, universelle Bausteine unter `src/components/ui`. Die UI-Farben haben semantische Rollen in `src/app/globals.css`. Komponenten sollen Rollen wie Primaraktion, Eingabefokus und Warnstatus verwenden.

Nach einer Aenderung an HTTP-Vertraegen aktualisiert `make api-types` die OpenAPI-Typen in `packages/types`. Clienttypen fuer API-Antworten sollen darauf aufbauen; reine UI-Zustaende bleiben bei ihrem Feature.
