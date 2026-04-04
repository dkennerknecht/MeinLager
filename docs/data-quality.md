# MeinLager Data Quality

Hersteller und andere Auswahlwerte koennen ueber Suggestion Catalogs normalisiert werden.

Grundprinzipien:

- `CASE_INSENSITIVE` ist Standard
- Aliases sind vorbereitet
- Merge-Logik bildet die Grundlage fuer spaetere Bereinigung
- kataloggestuetzte SELECT/MULTISELECT-Felder werden bevorzugt

Attribut-Sets helfen dabei, strukturierte Felder zentral zu definieren und trotzdem direkt aus dem Item-Kontext zu pflegen.
