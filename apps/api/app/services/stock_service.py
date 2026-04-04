from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.stock import StockMovement, StockMovementType
from app.models.user import User


class StockService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_current_stock(self, item_id: str) -> Decimal:
        total = self.db.scalar(
            select(func.coalesce(func.sum(StockMovement.quantity), 0)).where(StockMovement.item_id == item_id)
        )
        return Decimal(total or 0)

    def create_movement(
        self,
        item_id: str,
        quantity: float,
        movement_type: str,
        reason: str,
        note: str | None,
        actor_user: User | None,
        commit: bool = True,
    ) -> StockMovement:
        delta = Decimal(str(quantity))
        if delta == 0:
            raise api_error(400, "STOCK_INVALID_QUANTITY", "Quantity must not be zero.")

        movement_enum = StockMovementType(movement_type)
        if movement_enum == StockMovementType.IN and delta <= 0:
            raise api_error(400, "STOCK_INVALID_QUANTITY", "IN movements require a positive quantity.")
        if movement_enum == StockMovementType.OUT:
            delta = -abs(delta)
            if self.get_current_stock(item_id) + delta < 0:
                raise api_error(409, "STOCK_INSUFFICIENT", "Insufficient stock for OUT movement.")
        elif movement_enum == StockMovementType.IN:
            delta = abs(delta)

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
        return movement
