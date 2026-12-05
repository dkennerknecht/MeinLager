from __future__ import annotations

from decimal import Decimal
from enum import StrEnum
from typing import Optional

from sqlalchemy import Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class StockMovementType(StrEnum):
    IN = "IN"
    OUT = "OUT"
    CORRECTION = "CORRECTION"
    TRANSFER = "TRANSFER"


class StockMovement(ModelBase, TimestampMixin):
    __tablename__ = "stock_movements"

    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    movement_type: Mapped[StockMovementType] = mapped_column(Enum(StockMovementType, name="stock_movement_type"))
    reason: Mapped[str] = mapped_column(String(120))
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)

    item = relationship("Item")
