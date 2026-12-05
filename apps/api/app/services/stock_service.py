from collections.abc import Iterable
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.item import Item
from app.models.stock import StockMovement, StockMovementType
from app.models.user import User
from app.services.quantities import ledger_quantity


class StockService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def lock_items(self, item_ids: Iterable[str]) -> None:
        ids = set(item_ids)
        if not ids:
            return
        # Stable order for multi-item writers; NO KEY UPDATE is compatible with FK checks.
        stmt = select(Item.id).where(Item.id.in_(ids)).order_by(Item.id).with_for_update(key_share=True)
        missing = ids.difference(self.db.scalars(stmt))
        if missing:
            raise api_error(404, "ITEM_NOT_FOUND", "Item not found.", {"item_ids": sorted(missing)})

    def get_current_stock(self, item_id: str) -> Decimal:
        total = self.db.scalar(
            select(func.coalesce(func.sum(StockMovement.quantity), 0)).where(StockMovement.item_id == item_id)
        )
        return Decimal(total or 0)

    def create_movement(
        self,
        item_id: str,
        quantity: Decimal | float,
        movement_type: str,
        reason: str,
        note: str | None,
        actor_user: User | None,
        commit: bool = True,
    ) -> StockMovement:
        delta = ledger_quantity(quantity, "STOCK_INVALID_QUANTITY")
        if delta == 0:
            raise api_error(400, "STOCK_INVALID_QUANTITY", "Quantity must not be zero.")

        try:
            movement_enum = StockMovementType(movement_type)
        except ValueError:
            raise api_error(400, "STOCK_INVALID_MOVEMENT_TYPE", "Unknown stock movement type.") from None
        if movement_enum == StockMovementType.IN and delta <= 0:
            raise api_error(400, "STOCK_INVALID_QUANTITY", "IN movements require a positive quantity.")
        self.lock_items([item_id])
        if movement_enum == StockMovementType.OUT:
            delta = -abs(delta)
            if self.get_current_stock(item_id) + delta < 0:
                raise api_error(409, "STOCK_INSUFFICIENT", "Insufficient stock for OUT movement.")

        movement = StockMovement(
            item_id=item_id,
            quantity=delta,
            movement_type=movement_enum,
            reason=reason,
            note=note,
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(movement)
        if commit:
            self.db.commit()
            self.db.refresh(movement)
        else:
            self.db.flush()
        return movement
