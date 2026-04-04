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

Label-Links:

- Item -> `/items/{id}`
- Shelf -> `/storage/shelves/{id}`
- Drawer -> `/storage/drawers/{id}`
