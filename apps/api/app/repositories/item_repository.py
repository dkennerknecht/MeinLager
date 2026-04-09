from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.item import Item
from app.models.media import ItemImage
from app.models.storage import ItemStorageAssignment


class ItemRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(self) -> list[Item]:
        stmt = select(Item).options(joinedload(Item.category), joinedload(Item.item_type))
        return list(self.db.scalars(stmt).unique().all())

    def get(self, item_id: str) -> Item | None:
        stmt = (
            select(Item)
            .options(joinedload(Item.category), joinedload(Item.item_type), joinedload(Item.images))
            .where(Item.id == item_id)
        )
        return self.db.scalars(stmt).unique().first()

    def get_assignment(self, item_id: str) -> ItemStorageAssignment | None:
        return self.db.scalar(select(ItemStorageAssignment).where(ItemStorageAssignment.item_id == item_id))

    def list_images(self, item_id: str) -> list[ItemImage]:
        stmt = select(ItemImage).where(ItemImage.item_id == item_id).order_by(ItemImage.position, ItemImage.created_at)
        return list(self.db.scalars(stmt).all())
