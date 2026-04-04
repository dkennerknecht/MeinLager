from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.custom_fields import CustomField


class CustomFieldRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_fields(self) -> list[CustomField]:
        return list(self.db.scalars(select(CustomField).order_by(CustomField.scope_type, CustomField.position)).all())

    def get(self, field_id: str) -> CustomField | None:
        return self.db.scalar(select(CustomField).where(CustomField.id == field_id))
