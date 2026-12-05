from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.audit import AuditLog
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
            .execution_options(populate_existing=True)
        )
        return self.db.scalars(stmt).unique().first()

    def get_row(self, row_id: str) -> InventorySessionRow | None:
        stmt = select(InventorySessionRow).where(InventorySessionRow.id == row_id).execution_options(populate_existing=True)
        return self.db.scalar(stmt)

    def get_row_session_id(self, row_id: str) -> str | None:
        return self.db.scalar(select(InventorySessionRow.session_id).where(InventorySessionRow.id == row_id))

    def lock_session(self, session_id: str) -> InventorySession | None:
        stmt = (
            select(InventorySession)
            .where(InventorySession.id == session_id)
            .with_for_update(key_share=True)
            .execution_options(populate_existing=True)
        )
        return self.db.scalar(stmt)

    def get_finalize_movement_count(self, session_id: str) -> int:
        stmt = (
            select(AuditLog.payload_json)
            .where(AuditLog.entity_type == "inventory_session", AuditLog.entity_id == session_id, AuditLog.action == "finalize")
            .order_by(AuditLog.created_at, AuditLog.id)
            .limit(1)
        )
        return (self.db.scalar(stmt) or {}).get("generated_movements", 0)
