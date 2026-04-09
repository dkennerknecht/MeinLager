# MeinLager Import / Export

CSV-Import:

- Upload lokal speichern
- Parse und Validate
- Fehlerliste und Summary zurueckgeben
- Apply nur fuer validierte Runs
- keine stillen Teilimporte

CSV-Export:

- Item-Export mit Bestand und Storage-Zuordnung
- Inventory-Export mit Erwartet/Gezahlt/Delta
- Label-Export fuer `ITEM`, `SHELF`, `DRAWER`
- Brother-P-touch-Export fuer Shelves und Drawer als Semikolon-CSV:
  `Type;URL zum Drawer/Shelf;Shelf Code;Drawer Code;Label`

Label-Links:

- Item -> `/items/{id}`
- Shelf -> `/storage/shelves/{id}`
- Drawer -> `/storage/drawers/{id}`

Brother-P-touch:

- `ALL`, `LOCATIONS`, `SHELVES`, `DRAWERS` als Export-Scopes
- absolute URLs werden aus dem aktuellen Web-Host erzeugt
- Drawer-Code wird als `{Shelf Code}-{Drawer Code}` exportiert
