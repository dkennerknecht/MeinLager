from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.inventory import InventorySession, InventorySessionRow


class InventoryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_sessions(self) -> list[InventorySession]:
        stmt = select(InventorySession).order_by(InventorySession.created_at.desc())
        return list(self.db.scalars(stmt).all())

    def get_session(self, session_id: str) -> InventorySession | None:
        stmt = (
            select(InventorySession)
            .options(joinedload(InventorySession.rows).joinedload(InventorySessionRow.item))
            .where(InventorySession.id == session_id)
        )
        return self.db.scalars(stmt).unique().first()

    def get_row(self, row_id: str) -> InventorySessionRow | None:
        return self.db.scalar(select(InventorySessionRow).where(InventorySessionRow.id == row_id))
