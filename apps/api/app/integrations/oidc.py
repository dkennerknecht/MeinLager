from dataclasses import dataclass

from app.core.config import settings


@dataclass
class OidcSettings:
    issuer: str | None = settings.oidc_issuer
    client_id: str | None = settings.oidc_client_id
    client_secret: str | None = settings.oidc_client_secret
