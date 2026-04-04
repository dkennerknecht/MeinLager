from __future__ import annotations

from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, Enum, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin
from app.models.technical_fields import AttributeDataType


class CustomFieldScopeType(StrEnum):
    RESERVATION = "RESERVATION"
    INVENTORY_ROW = "INVENTORY_ROW"


class CustomField(ModelBase, TimestampMixin):
    __tablename__ = "custom_fields"
    __table_args__ = (UniqueConstraint("scope_type", "key", name="uq_custom_field_scope_key"),)

    key: Mapped[str] = mapped_column(String(120))
    label: Mapped[str] = mapped_column(String(120))
    data_type: Mapped[AttributeDataType] = mapped_column(Enum(AttributeDataType, name="custom_field_data_type"))
    scope_type: Mapped[CustomFieldScopeType] = mapped_column(
        Enum(CustomFieldScopeType, name="custom_field_scope_type")
    )
    required: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    is_catalog_backed: Mapped[bool] = mapped_column(default=False)
    suggestion_catalog_id: Mapped[Optional[str]] = mapped_column(ForeignKey("suggestion_catalogs.id"), nullable=True)


class ReservationCustomFieldValue(ModelBase, TimestampMixin):
    __tablename__ = "reservation_custom_field_values"
    __table_args__ = (UniqueConstraint("reservation_id", "custom_field_id", name="uq_reservation_custom_value"),)

    reservation_id: Mapped[str] = mapped_column(ForeignKey("reservations.id", ondelete="CASCADE"))
    custom_field_id: Mapped[str] = mapped_column(ForeignKey("custom_fields.id", ondelete="CASCADE"))
    value_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    value_number: Mapped[Optional[float]] = mapped_column(Numeric(14, 3), nullable=True)
    value_boolean: Mapped[Optional[bool]] = mapped_column(nullable=True)
    value_date: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    value_json: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)


class InventoryRowCustomFieldValue(ModelBase, TimestampMixin):
    __tablename__ = "inventory_row_custom_field_values"
    __table_args__ = (UniqueConstraint("inventory_row_id", "custom_field_id", name="uq_inventory_row_custom_value"),)

    inventory_row_id: Mapped[str] = mapped_column(ForeignKey("inventory_session_rows.id", ondelete="CASCADE"))
    custom_field_id: Mapped[str] = mapped_column(ForeignKey("custom_fields.id", ondelete="CASCADE"))
    value_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    value_number: Mapped[Optional[float]] = mapped_column(Numeric(14, 3), nullable=True)
    value_boolean: Mapped[Optional[bool]] = mapped_column(nullable=True)
    value_date: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    value_json: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
