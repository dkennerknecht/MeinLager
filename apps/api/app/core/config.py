from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "postgresql+psycopg://meinlager:meinlager@postgres:5432/meinlager"
    session_secret: str = "change-me"
    app_base_url: str = "http://localhost:3000"
    api_base_url: str = "http://localhost:8000"
    upload_dir: str = "/data/uploads"
    attachment_dir: str = "/data/attachments"
    backup_dir: str = "/data/backups"
    max_upload_size_mb: int = 10
    oidc_issuer: str | None = None
    oidc_client_id: str | None = None
    oidc_client_secret: str | None = None
    openai_api_key: str | None = None
    admin_email: str | None = None
    admin_password: str | None = None
    web_origin: str = "http://localhost:3000"

    session_cookie_name: str = Field(default="meinlager_session")

    @property
    def upload_root(self) -> Path:
        return Path(self.upload_dir)

    @property
    def secure_cookies(self) -> bool:
        return self.environment.lower() in {"production", "staging"}


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
