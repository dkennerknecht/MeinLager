from __future__ import annotations

from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, CheckConstraint, Enum, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class AttributeDataType(StrEnum):
    TEXT = "TEXT"
    NUMBER = "NUMBER"
    BOOLEAN = "BOOLEAN"
    SELECT = "SELECT"
    MULTISELECT = "MULTISELECT"
    DATE = "DATE"


class AttributeSet(ModelBase, TimestampMixin):
    __tablename__ = "attribute_sets"

    name: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    attributes = relationship("Attribute", back_populates="attribute_set", cascade="all, delete-orphan")


class Attribute(ModelBase, TimestampMixin):
    __tablename__ = "attributes"
    __table_args__ = (UniqueConstraint("attribute_set_id", "key", name="uq_attribute_set_key"),)

    attribute_set_id: Mapped[str] = mapped_column(ForeignKey("attribute_sets.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(120))
    label: Mapped[str] = mapped_column(String(120))
    data_type: Mapped[AttributeDataType] = mapped_column(Enum(AttributeDataType, name="attribute_data_type"))
    unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    required: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    help_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    suggestion_catalog_id: Mapped[Optional[str]] = mapped_column(ForeignKey("suggestion_catalogs.id"), nullable=True)

    attribute_set = relationship("AttributeSet", back_populates="attributes")


class AttributeSetAssignment(ModelBase, TimestampMixin):
    __tablename__ = "attribute_set_assignments"
    __table_args__ = (
        CheckConstraint("category_id IS NOT NULL OR item_type_id IS NOT NULL", name="ck_assignment_has_scope"),
    )

    attribute_set_id: Mapped[str] = mapped_column(ForeignKey("attribute_sets.id", ondelete="CASCADE"))
    category_id: Mapped[Optional[str]] = mapped_column(ForeignKey("categories.id"), nullable=True)
    item_type_id: Mapped[Optional[str]] = mapped_column(ForeignKey("item_types.id"), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    attribute_set = relationship("AttributeSet")
    category = relationship("Category")
    item_type = relationship("ItemType")


class ItemAttributeValue(ModelBase, TimestampMixin):
    __tablename__ = "item_attribute_values"
    __table_args__ = (UniqueConstraint("item_id", "attribute_id", name="uq_item_attribute_value"),)

    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"))
    attribute_id: Mapped[str] = mapped_column(ForeignKey("attributes.id", ondelete="CASCADE"))
    value_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    value_number: Mapped[Optional[float]] = mapped_column(Numeric(14, 3), nullable=True)
    value_boolean: Mapped[Optional[bool]] = mapped_column(nullable=True)
    value_date: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    value_json: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)

    item = relationship("Item")
    attribute = relationship("Attribute")
