# MeinLager AI Count

AI Count ist eine Vorschlagsfunktion.

- keine automatische Buchung
- nutzbar auf Item-Detail und Inventory Row
- Bildtypen: JPEG, PNG, WEBP
- Groesse serverseitig begrenzt
- Provider per ENV:
  - `AI_COUNT_PROVIDER=openai` (benoetigt `OPENAI_API_KEY`)
  - `AI_COUNT_PROVIDER=opencv` (lokal, ohne API-Key)

Der gespeicherte Run dokumentiert Quelle, Status, Ergebnis, Confidence und rohe Providerdaten.

## Lokale ML-Alternative

Fuer lokalen Betrieb ohne externen Provider gibt es ein Trainings-Setup unter:

- [apps/api/ml/README.md](/Users/dkennerknecht/MeinLager/apps/api/ml/README.md)

Damit kann ein eigenes YOLO-Modell trainiert, auf Count-Metriken bewertet und als ONNX exportiert werden.
Fuer die Label-Erstellung gibt es ein lokales GUI-Tool:

- `make ml-annotate`

Fuer Count-ML ohne Bounding-Boxes (`image,count`) gibt es:

- `make ml-count-csv ...`
- `make ml-count-train ...`
- `make ml-count-benchmark ...`
