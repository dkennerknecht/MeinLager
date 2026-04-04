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
