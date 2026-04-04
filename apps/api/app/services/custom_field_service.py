from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.custom_fields import CustomField, CustomFieldScopeType
from app.models.technical_fields import AttributeDataType
from app.repositories.custom_field_repository import CustomFieldRepository


class CustomFieldService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = CustomFieldRepository(db)

    def create_field(self, payload: dict) -> CustomField:
        field = CustomField(
            key=payload["key"],
            label=payload["label"],
            data_type=AttributeDataType(payload["data_type"]),
            scope_type=CustomFieldScopeType(payload["scope_type"]),
            required=payload.get("required", False),
            is_catalog_backed=payload.get("is_catalog_backed", False),
            suggestion_catalog_id=payload.get("suggestion_catalog_id"),
        )
        self.db.add(field)
        self.db.commit()
        self.db.refresh(field)
        return field

    def update_field(self, field_id: str, payload: dict) -> CustomField:
        field = self.repo.get(field_id)
        if not field:
            raise api_error(404, "CUSTOM_FIELD_NOT_FOUND", "Custom field not found.")
        for key, value in payload.items():
            if value is not None:
                setattr(field, key, value)
        self.db.commit()
        self.db.refresh(field)
        return field

    def list_fields(self) -> list[CustomField]:
        return self.repo.list_fields()

    def get_item_values(self, item_id: str) -> list:
        return []

    def upsert_item_values(self, item_id: str, payload: list[dict]) -> list:
        return []
