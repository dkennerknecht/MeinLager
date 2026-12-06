# MeinLager AI Count

Auf Artikel- und Inventurseiten verwendet MeinLager OpenAI Vision. Der
Artikelname wird als Kontext zusammen mit einer ausgerichteten JPEG-Version
ohne EXIF an den Provider uebermittelt. OpenCV und Count-ML bleiben fuer
lokale Experimente verfuegbar. Ihre Ergebnisse und aeltere Vorschlaege
koennen keinen Bestand buchen.

- keine automatische Buchung: Ein Klick auf **KI-Vorschlag uebernehmen** bestaetigt die angezeigte Zahl. Die API vergleicht sie weiterhin mit dem gespeicherten Vorschlag.
- bei uneindeutiger Anzahl oder widerspruechlichem Gegencheck kommt kein Vorschlag zur Buchung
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
