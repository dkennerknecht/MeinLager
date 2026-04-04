from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.audit import AuditLog
from app.models.inventory import InventoryRowStatus, InventorySession, InventorySessionRow, InventorySessionStatus
from app.models.user import User
from app.repositories.inventory_repository import InventoryRepository
from app.services.stock_service import StockService


class InventoryService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = InventoryRepository(db)
        self.stock_service = StockService(db)

    def create_session(self, name: str, scope_type: str | None, scope_ref_id: str | None, actor_user: User) -> InventorySession:
        session = InventorySession(
            name=name,
            scope_type=scope_type,
            scope_ref_id=scope_ref_id,
            status=InventorySessionStatus.DRAFT,
            started_by_user_id=actor_user.id,
            started_at=datetime.now(UTC),
        )
        self.db.add(session)
        self.db.commit()
        return self.repo.get_session(str(session.id))

    def list_sessions(self) -> list[InventorySession]:
        return self.repo.list_sessions()

    def get_session(self, session_id: str) -> InventorySession:
        session = self.repo.get_session(session_id)
        if not session:
            raise api_error(404, "INVENTORY_SESSION_NOT_FOUND", "Inventory session not found.")
        return session

    def add_rows(self, session_id: str, rows: list[dict]) -> InventorySession:
        session = self.get_session(session_id)
        if session.status in {InventorySessionStatus.FINALIZED, InventorySessionStatus.CANCELLED}:
            raise api_error(409, "INVENTORY_SESSION_READONLY", "Session is readonly.")
        for row in rows:
            expected = self.stock_service.get_current_stock(row["item_id"])
            self.db.add(
                InventorySessionRow(
                    session_id=session.id,
                    item_id=row["item_id"],
                    note=row.get("note"),
                    expected_stock=expected,
                    delta=None,
                    status=InventoryRowStatus.OPEN,
                )
            )
        self.db.commit()
        return self.get_session(session_id)

    def update_row(self, row_id: str, payload: dict) -> InventorySessionRow:
        row = self.repo.get_row(row_id)
        if not row:
            raise api_error(404, "INVENTORY_ROW_NOT_FOUND", "Inventory row not found.")
        if row.session.status == InventorySessionStatus.FINALIZED:
            raise api_error(409, "INVENTORY_SESSION_READONLY", "Finalized inventory rows are readonly.")
        if payload.get("counted_stock") is not None:
            row.counted_stock = Decimal(str(payload["counted_stock"]))
            if row.expected_stock is not None:
                row.delta = Decimal(str(row.counted_stock)) - Decimal(str(row.expected_stock))
        if payload.get("note") is not None:
            row.note = payload["note"]
        if payload.get("status") is not None:
            row.status = InventoryRowStatus(payload["status"])
        elif payload.get("counted_stock") is not None:
            row.status = InventoryRowStatus.COUNTED
        self.db.commit()
        self.db.refresh(row)
        return row

    def finalize_session(self, session_id: str, actor_user: User) -> dict:
        session = self.get_session(session_id)
        if session.status == InventorySessionStatus.FINALIZED:
            raise api_error(409, "INVENTORY_FINALIZE_CONFLICT", "Inventory session was already finalized.")
        generated = 0
        for row in session.rows:
            delta = Decimal(str(row.delta or 0))
            if delta != 0:
                self.stock_service.create_movement(
                    item_id=str(row.item_id),
                    quantity=float(delta),
                    movement_type="CORRECTION",
                    reason="INVENTORY_FINALIZE",
                    note=row.note,
                    actor_user=actor_user,
                    commit=False,
                )
                generated += 1
            row.status = InventoryRowStatus.REVIEWED if row.status != InventoryRowStatus.SKIPPED else row.status
        session.status = InventorySessionStatus.FINALIZED
        session.finalized_by_user_id = actor_user.id
        session.finalized_at = datetime.now(UTC)
        self.db.add(
            AuditLog(
                actor_user_id=actor_user.id,
                entity_type="inventory_session",
                entity_id=str(session.id),
                action="finalize",
                payload_json={"generated_movements": generated},
            )
        )
        self.db.commit()
        return {"session_id": str(session.id), "status": session.status.value, "generated_movements": generated}
