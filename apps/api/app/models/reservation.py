from __future__ import annotations

from decimal import Decimal
from enum import StrEnum
from typing import Optional

from sqlalchemy import Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class ReservationTargetType(StrEnum):
    PROJECT = "PROJECT"
    PERSON = "PERSON"
    OTHER = "OTHER"


class ReservationStatus(StrEnum):
    ACTIVE = "ACTIVE"
    RELEASED = "RELEASED"
    CONSUMED = "CONSUMED"
    CANCELLED = "CANCELLED"


class Reservation(ModelBase, TimestampMixin):
    __tablename__ = "reservations"

    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    target_type: Mapped[Optional[ReservationTargetType]] = mapped_column(
        Enum(ReservationTargetType, name="reservation_target_type"), nullable=True
    )
    target_label: Mapped[str] = mapped_column(String(255))
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[ReservationStatus] = mapped_column(
        Enum(ReservationStatus, name="reservation_status"), default=ReservationStatus.ACTIVE
    )
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)

    item = relationship("Item")
