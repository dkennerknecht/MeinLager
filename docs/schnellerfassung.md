# Schnellerfassung mit dem iPhone

1. Im Heimnetz den QR-Code am Regal oder an der Schublade mit der iPhone-Kamera scannen und den Link antippen.
2. In MeinLager bei Bedarf anmelden und **Artikel hier erfassen** wählen.
3. **Foto aufnehmen** antippen, Aufnahme bestätigen und die Meldung **Entwurf gespeichert** abwarten. Für weitere Artikel **Nächsten Artikel fotografieren** antippen. Der Lagerplatz bleibt ausgewählt.
4. Unter **Meine Entwürfe** (auch im Artikel-Menü erreichbar) KI-Titel prüfen oder Titel ergänzen. **Artikel anlegen** übernimmt Titel, Foto und Lagerplatz. Die Erfassung bucht keine Bestandsmenge.

Fotos aus der Mediathek sind ebenfalls möglich. JPEG, PNG, WebP, AVIF und HEIC/HEIF werden serverseitig ausgerichtet, auf maximal 2200 Pixel Kantenlänge verkleinert und ohne EXIF als JPEG gespeichert. Das normale Upload-Limit gilt auch hier. Mehrere verschiedene Artikel in einer Aufnahme machen einen Titelvorschlag weniger zuverlässig.

Entwürfe sind nur im eigenen Konto mit Schreibrechten sichtbar. Das Foto wird vor der KI-Anfrage gespeichert. Die API arbeitet die Datenbank-Warteschlange nach einem Neustart weiter ab. Unklare oder ausgefallene Vorschläge können manuell ersetzt werden. Die Aufnahme funktioniert auch ohne KI.

Die optionale KI nutzt den serverseitigen `OPENAI_API_KEY` und schickt nur das aufbereitete Artikelfoto, keine Lagerdaten. `CAPTURE_AI_ENABLED=false` deaktiviert die Funktion global, `CAPTURE_AI_MODEL` legt das Modell fest. Die Aufnahmeansicht bietet zusätzlich einen Schalter pro Erfassung. Bestätigte Artikel und offene Entwürfe sind in den regulären Backups enthalten.
