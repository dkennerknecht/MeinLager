# MeinLager Auth

MeinLager authentifiziert lokale Benutzer per Cookie und speichert widerrufbare Sessions serverseitig.

- Passwort-Hashing mit Argon2
- E-Mail-Normalisierung auf lower-case
- HttpOnly-Cookie mit einem zufaelligen Session-Token und serverseitig gepruefter Ablaufzeit
- `SameSite=lax`
- `Secure` in Produktion

Rollen:

- `ADMINISTRATOR`
- `EDITOR`
- `VIEWER`

OIDC ist strukturell vorbereitet, teilt sich spaeter aber denselben lokalen User- und Rollen-Kontext.
