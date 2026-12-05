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
    backup_retention_days: int = 30
    max_upload_size_mb: int = 10
    max_item_images_per_item: int = 10
    oidc_issuer: str | None = None
    oidc_client_id: str | None = None
    oidc_client_secret: str | None = None
    openai_api_key: str | None = None
    openai_image_count_model: str = "gpt-4.1"
    capture_ai_enabled: bool = True
    capture_ai_model: str = "gpt-4.1-mini"
    item_photo_ai_enabled: bool = True
    item_photo_ai_model: str = "gpt-image-2.6-flare"
    ai_count_provider: str = "openai"
    count_ml_model_path: str = "apps/api/ml/models/count-regressor.user22.pkl"
    count_ml_reports_dir: str = "apps/api/ml/reports"
    admin_email: str | None = None
    admin_password: str | None = None
    web_origin: str = "http://localhost:3000"
    cors_origin_regex: str | None = None
    session_cookie_secure: bool | None = None

    session_cookie_name: str = Field(default="meinlager_session")
    session_ttl_seconds: int = Field(default=86400, gt=0, le=30 * 86400)

    @property
    def upload_root(self) -> Path:
        return Path(self.upload_dir)

    @property
    def capture_ai_available(self) -> bool:
        return self.capture_ai_enabled and bool(self.openai_api_key)

    @property
    def item_photo_ai_available(self) -> bool:
        return self.item_photo_ai_enabled and bool(self.openai_api_key)

    @property
    def secure_cookies(self) -> bool:
        if self.session_cookie_secure is not None:
            return self.session_cookie_secure
        return self.environment.lower() in {"production", "staging"}

    @property
    def allowed_cors_origin_regex(self) -> str | None:
        if self.cors_origin_regex:
            return self.cors_origin_regex
        if self.environment.lower() in {"development", "dev", "local"}:
            return (
                r"^https?://("
                r"localhost|127\.0\.0\.1|0\.0\.0\.0|"
                r"10(?:\.\d{1,3}){3}|"
                r"192\.168(?:\.\d{1,3}){2}|"
                r"172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}"
                r")(?::\d+)?$"
            )
        return None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
