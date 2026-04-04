# MeinLager API

Basis:

- Health: `GET /health`
- Versionierte API: `/api/v1/*`

Wichtige Module:

- Auth: Login, Logout, Session
- Items: Liste, Detail, Update, Movements, Images, Reservations, Attributwerte
- Storage: Overview, Shelf-Detail, Drawer-Detail
- Inventory: Sessions, Rows, Finalize
- Meta: Kategorien, Typen, Hersteller-Suggestions, Kataloge
- Attribute-Sets: Sets, Attribute, Assignments
- Custom Fields: freie Zusatzfelder fuer Reservationen und Inventory Rows
- Import/Export: CSV Validate, Apply, Export
- AI: Bildzaehlung als Vorschlag

Fehlerformat:

```json
{
  "error": {
    "code": "SOME_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```
