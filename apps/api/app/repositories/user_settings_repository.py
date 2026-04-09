from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user_settings import UserSettings


class UserSettingsRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_for_user(self, user_id: str) -> UserSettings | None:
        return self.db.scalar(select(UserSettings).where(UserSettings.user_id == user_id))
