from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.audit import AuditLog
from app.models.inventory import InventoryRowStatus, InventorySession, InventorySessionRow, InventorySessionStatus
from app.models.user import User
from app.repositories.inventory_repository import InventoryRepository
from app.services.quantities import ledger_quantity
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
        self._assert_editable(self._get_session_for_write(session_id))
        seen = {row.item_id for row in self.get_session(session_id).rows}
        for row in rows:
            item_id = row["item_id"]
            if item_id in seen:
                raise api_error(409, "INVENTORY_ROW_EXISTS", "Item is already in this inventory session.", {"item_id": item_id})
            seen.add(item_id)
        self.stock_service.lock_items(row["item_id"] for row in rows)
        for row in rows:
            expected = ledger_quantity(self.stock_service.get_current_stock(row["item_id"]), "INVENTORY_INVALID_QUANTITY")
            self.db.add(
                InventorySessionRow(
                    session_id=session_id,
                    item_id=row["item_id"],
                    note=row.get("note"),
                    expected_stock=expected,
                    delta=None,
                    status=InventoryRowStatus.OPEN,
                )
            )
        self.db.commit()
        return self.get_session(session_id)

    def get_editable_row(self, row_id: str) -> InventorySessionRow:
        session_id = self.repo.get_row_session_id(row_id)
        if session_id is None:
            raise api_error(404, "INVENTORY_ROW_NOT_FOUND", "Inventory row not found.")
        session = self._get_session_for_write(session_id)
        self._assert_editable(session)
        row = self.repo.get_row(row_id)
        if not row:
            raise api_error(404, "INVENTORY_ROW_NOT_FOUND", "Inventory row not found.")
        return row

    def set_counted_stock(self, row: InventorySessionRow, value: Decimal | float) -> None:
        counted = ledger_quantity(value, "INVENTORY_INVALID_QUANTITY")
        if Decimal(str(value)) < 0:
            raise api_error(400, "INVENTORY_INVALID_QUANTITY", "Counted stock must not be negative.")
        delta = (
            ledger_quantity(counted - row.expected_stock, "INVENTORY_INVALID_QUANTITY")
            if row.expected_stock is not None else None
        )
        row.counted_stock = counted
        row.delta = delta
        row.status = InventoryRowStatus.COUNTED

    def update_row(self, row_id: str, payload: dict) -> InventorySessionRow:
        row = self.get_editable_row(row_id)
        try:
            status = InventoryRowStatus(payload["status"]) if payload.get("status") is not None else None
        except ValueError:
            raise api_error(400, "INVENTORY_INVALID_ROW_STATUS", "Unknown inventory row status.") from None
        if payload.get("counted_stock") is not None:
            self.set_counted_stock(row, payload["counted_stock"])
        if payload.get("note") is not None:
            row.note = payload["note"]
        if status is not None:
            row.status = status
        self.db.commit()
        self.db.refresh(row)
        return row

    def finalize_session(self, session_id: str, actor_user: User) -> dict:
        session = self._get_session_for_write(session_id)
        if session.status == InventorySessionStatus.FINALIZED:
            result = self._finalize_result(session, self.repo.get_finalize_movement_count(session_id))
            self.db.commit()
            return result
        self._assert_editable(session)
        # Preserve the snapshot delta rather than overwriting intervening movements.
        eligible = [
            row for row in self.get_session(session_id).rows
            if row.status in {InventoryRowStatus.COUNTED, InventoryRowStatus.REVIEWED}
            and row.counted_stock is not None and row.expected_stock is not None
        ]
        corrections = [
            (row, ledger_quantity(row.counted_stock - row.expected_stock, "INVENTORY_INVALID_QUANTITY"))
            for row in eligible
        ]
        self.stock_service.lock_items(row.item_id for row, delta in corrections if delta != 0)
        for row, delta in corrections:
            if delta < 0 and self.stock_service.get_current_stock(row.item_id) + delta < 0:
                raise api_error(
                    409, "INVENTORY_INSUFFICIENT_STOCK", "Inventory correction would make stock negative.",
                    {"item_id": row.item_id},
                )
        generated = 0
        for row, delta in corrections:
            if delta != 0:
                self.stock_service.create_movement(
                    item_id=row.item_id, quantity=delta, movement_type="CORRECTION", reason="INVENTORY_FINALIZE",
                    note=row.note, actor_user=actor_user, commit=False,
                )
                generated += 1
            row.status = InventoryRowStatus.REVIEWED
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
        result = self._finalize_result(session, generated)
        self.db.commit()
        return result

    def _get_session_for_write(self, session_id: str) -> InventorySession:
        session = self.repo.lock_session(session_id)
        if session is None:
            raise api_error(404, "INVENTORY_SESSION_NOT_FOUND", "Inventory session not found.")
        return session

    @staticmethod
    def _assert_editable(session: InventorySession) -> None:
        if session.status in {InventorySessionStatus.FINALIZED, InventorySessionStatus.CANCELLED}:
            raise api_error(409, "INVENTORY_SESSION_READONLY", "Session is readonly.")

    @staticmethod
    def _finalize_result(session: InventorySession, generated: int) -> dict:
        return {"session_id": session.id, "status": session.status.value, "generated_movements": generated}
