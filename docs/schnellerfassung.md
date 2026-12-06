# Schnellerfassung mit dem iPhone

1. Im Heimnetz den QR-Code am Regal oder an der Schublade mit der iPhone-Kamera scannen und den Link antippen.
2. In MeinLager bei Bedarf anmelden und **Artikel hier erfassen** wählen.
3. **Artikelfoto aufnehmen** antippen. Nach dem Speichern kannst du mit **Detailfoto hinzufügen** bis zu vier weitere Fotos desselben Artikels ergänzen, etwa ein Typenschild oder Lageretikett. **Nächsten Artikel fotografieren** startet einen eigenen Entwurf am selben Lagerplatz.
4. Direkt in der Schnellerfassung Fach, Titel, Artikelnummer, Hersteller und Stückzahl eintragen. Mit **Foto für Stückzahl** kannst du ein separates Foto der ausgelegten Artikel auswerten lassen. **Vorschlag übernehmen** füllt nur das editierbare Mengenfeld. Das Zählfoto landet nicht in der Galerie.
5. **Artikel speichern** legt den Artikel inklusive Fach und Fotos an und bucht die eingetragene positive Stückzahl einmalig als Anfangsbestand. Danach bleibt der Lagerplatz ausgewählt und **Nächsten Artikel fotografieren** ist verfügbar. Alternativ speichert **Als Entwurf später fertigstellen** Foto und Eingaben ohne Buchung. Unter **Meine Entwürfe** kannst du sie später weiterbearbeiten.

Fotos aus der Mediathek sind ebenfalls möglich. JPEG, PNG, WebP, AVIF und HEIC/HEIF werden serverseitig ausgerichtet, auf maximal 2200 Pixel Kantenlänge verkleinert und ohne EXIF als JPEG gespeichert. Das normale Upload-Limit gilt auch hier. Mehrere verschiedene Artikel in einer Aufnahme machen einen Titelvorschlag weniger zuverlässig.

Entwürfe sind nur im eigenen Konto mit Schreibrechten sichtbar. Das Foto wird vor der KI-Anfrage gespeichert. Die API arbeitet die Datenbank-Warteschlange nach einem Neustart weiter ab. Unklare oder ausgefallene Vorschläge können manuell ersetzt werden. Die Aufnahme funktioniert auch ohne KI.

Die optionale KI nutzt den serverseitigen `OPENAI_API_KEY`. Sie bekommt das Artikelfoto und seine optionalen Detailfotos, aber keine separaten Lagerdaten. Gelesene Angaben sind Vorschläge für die Beschreibung; technische Felder werden nicht automatisch befüllt. `CAPTURE_AI_ENABLED=false` deaktiviert die Funktion global, `CAPTURE_AI_MODEL` legt das Modell fest. Der Schalter in der Aufnahmeansicht gilt für den nächsten Artikel samt Detailfotos. Bestätigte Artikel und offene Entwürfe sind in den regulären Backups enthalten.

## Artikelfoto mit KI aufbereiten

Nach dem Anlegen des Artikels das gewünschte Foto auf der Artikelseite auswählen und **Mit KI aufbereiten** antippen. Die Bearbeitung läuft im Hintergrund und legt pro Original eine separate Version ab. Bei geeignetem Hintergrund wird der Bildausschnitt zusätzlich lokal enger zugeschnitten. **Enger zuschneiden** wendet denselben lokalen Zuschnitt auf eine vorhandene KI-Version an, ohne einen neuen OpenAI-Aufruf.

Mit **KI-Version übernehmen** legst du fest, welche Version dieses Fotos in der Galerie angezeigt wird. Beim ersten Galeriefoto gilt die Auswahl auch als Vorschaubild in der Artikelliste und im Lager. **Original anzeigen** macht die Auswahl rückgängig. Das Original und eine gegebenenfalls unbeschnittene KI-Version bleiben verfügbar. Für Aufdrucke und technische Merkmale ist das Original maßgeblich.

Die Bearbeitung erfolgt nur auf Nachfrage und setzt Schreibrechte voraus. Sie nutzt den vorhandenen serverseitigen `OPENAI_API_KEY`. Modell und Freigabe sind unabhängig von der Titelerkennung über `ITEM_PHOTO_AI_MODEL` und `ITEM_PHOTO_AI_ENABLED` konfigurierbar. Das Ergebnis wird regulär mitgesichert.
