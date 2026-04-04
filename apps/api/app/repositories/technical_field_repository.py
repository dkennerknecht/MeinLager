from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.technical_fields import Attribute, AttributeSet, AttributeSetAssignment, ItemAttributeValue


class TechnicalFieldRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_sets(self) -> list[AttributeSet]:
        stmt = select(AttributeSet).options(joinedload(AttributeSet.attributes))
        return list(self.db.scalars(stmt).unique().all())

    def get_set(self, set_id: str) -> AttributeSet | None:
        stmt = select(AttributeSet).options(joinedload(AttributeSet.attributes)).where(AttributeSet.id == set_id)
        return self.db.scalars(stmt).unique().first()

    def list_assignments(self) -> list[AttributeSetAssignment]:
        return list(self.db.scalars(select(AttributeSetAssignment)).all())

    def list_values_for_item(self, item_id: str) -> list[ItemAttributeValue]:
        stmt = select(ItemAttributeValue).options(joinedload(ItemAttributeValue.attribute)).where(
            ItemAttributeValue.item_id == item_id
        )
        return list(self.db.scalars(stmt).unique().all())

    def get_attribute(self, attribute_id: str) -> Attribute | None:
        return self.db.scalar(select(Attribute).where(Attribute.id == attribute_id))
