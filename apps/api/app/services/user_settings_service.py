from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.user_settings import ThemeMode, ThemePlate, UserSettings
from app.repositories.user_settings_repository import UserSettingsRepository


class UserSettingsService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = UserSettingsRepository(db)

    def get_or_create_for_user(self, user_id: str) -> UserSettings:
        settings = self.repo.get_for_user(user_id)
        if settings:
            return settings

        settings = UserSettings(user_id=user_id, theme_mode=ThemeMode.SYSTEM, theme_plate=ThemePlate.DEFAULT)
        self.db.add(settings)
        self.db.commit()
        self.db.refresh(settings)
        return settings

    def update_for_user(self, user_id: str, payload: dict[str, str]) -> UserSettings:
        settings = self.get_or_create_for_user(user_id)
        settings.theme_mode = self._parse_theme_mode(payload["theme_mode"])
        settings.theme_plate = self._parse_theme_plate(payload["theme_plate"])
        self.db.commit()
        self.db.refresh(settings)
        return settings

    def _parse_theme_mode(self, value: str) -> ThemeMode:
        try:
            return ThemeMode(value)
        except ValueError as exc:
            raise api_error(422, "USER_SETTINGS_INVALID_THEME_MODE", "Invalid theme mode.") from exc

    def _parse_theme_plate(self, value: str) -> ThemePlate:
        try:
            return ThemePlate(value)
        except ValueError as exc:
            raise api_error(422, "USER_SETTINGS_INVALID_THEME_PLATE", "Invalid theme plate.") from exc
