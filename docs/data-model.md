# MeinLager Datenmodell

Kernobjekte:

- `items` mit `name`, `manufacturer`, `description`, `category_id`, `item_type_id`, `unit`, `minimum_stock`
- `stock_movements` als einzige fuehrende Wahrheit fuer Bestand
- `reservations` fuer verfuegbaren Bestand
- `inventory_sessions` und `inventory_session_rows` fuer Inventuren
- `attribute_sets`, `attributes`, `attribute_set_assignments`, `item_attribute_values`
- `suggestion_catalogs` und `suggestion_catalog_values`
- `item_images`, `import_runs`, `export_runs`, `ai_count_runs`, `audit_logs`

Bestandsbegriffe:

- `current_stock`: Summe aller `stock_movements.quantity`
- `reserved_stock`: Summe aktiver Reservierungen
- `available_stock`: `current_stock - reserved_stock`

Attribut-Sets:

- koennen Kategorie, Typ oder Kategorie+Typ zugewiesen werden
- mehrere Sets pro Scope sind erlaubt
- Pflichtattribute erzeugen Warnungen bei bestehenden Items, wenn noch kein Wert gesetzt ist
