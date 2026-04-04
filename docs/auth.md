# MeinLager Auth

MeinLager nutzt lokal funktionsfaehige Cookie-Session-Auth.

- Passwort-Hashing mit Argon2
- E-Mail-Normalisierung auf lower-case
- signiertes HttpOnly-Cookie
- `SameSite=lax`
- `Secure` in Produktion

Rollen:

- `ADMIN`
- `WRITE`
- `READ`

OIDC ist strukturell vorbereitet, teilt sich spaeter aber denselben lokalen User- und Rollen-Kontext.
