from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class InventorySessionStatus(StrEnum):
    DRAFT = "DRAFT"
    REVIEW = "REVIEW"
    FINALIZED = "FINALIZED"
    CANCELLED = "CANCELLED"


class InventoryScopeType(StrEnum):
    ALL = "ALL"
    LOCATION = "LOCATION"
    SHELF = "SHELF"
    DRAWER = "DRAWER"
    BIN = "BIN"
    CATEGORY = "CATEGORY"


class InventoryRowStatus(StrEnum):
    OPEN = "OPEN"
    COUNTED = "COUNTED"
    REVIEWED = "REVIEWED"
    SKIPPED = "SKIPPED"


class InventorySession(ModelBase, TimestampMixin):
    __tablename__ = "inventory_sessions"

    name: Mapped[str] = mapped_column(String(255))
    status: Mapped[InventorySessionStatus] = mapped_column(
        Enum(InventorySessionStatus, name="inventory_session_status"), default=InventorySessionStatus.DRAFT
    )
    scope_type: Mapped[Optional[InventoryScopeType]] = mapped_column(
        Enum(InventoryScopeType, name="inventory_scope_type"), nullable=True
    )
    scope_ref_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    started_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
    finalized_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    finalized_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    rows = relationship("InventorySessionRow", back_populates="session", cascade="all, delete-orphan")


class InventorySessionRow(ModelBase, TimestampMixin):
    __tablename__ = "inventory_session_rows"
    __table_args__ = (
        UniqueConstraint("session_id", "item_id", name="uq_inventory_row_session_item"),
        CheckConstraint(
            "counted_stock BETWEEN 0 AND 99999999999.999",
            name="ck_inventory_row_counted_stock",
        ),
    )

    session_id: Mapped[str] = mapped_column(ForeignKey("inventory_sessions.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    expected_stock: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 3), nullable=True)
    counted_stock: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 3), nullable=True)
    delta: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 3), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[InventoryRowStatus] = mapped_column(
        Enum(InventoryRowStatus, name="inventory_row_status"), default=InventoryRowStatus.OPEN
    )

    session = relationship("InventorySession", back_populates="rows")
    item = relationship("Item")
