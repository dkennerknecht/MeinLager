from __future__ import annotations

from decimal import Decimal
from typing import Optional

from sqlalchemy import ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class Item(ModelBase, TimestampMixin):
    __tablename__ = "items"

    name: Mapped[str] = mapped_column(String(255), index=True)
    manufacturer: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    article_number: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category_id: Mapped[Optional[str]] = mapped_column(ForeignKey("categories.id"), nullable=True)
    item_type_id: Mapped[Optional[str]] = mapped_column(ForeignKey("item_types.id"), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="INCOMING", server_default="INCOMING", index=True)
    unit: Mapped[str] = mapped_column(String(32), default="pcs", server_default="pcs")
    minimum_stock: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 3), nullable=True)

    category = relationship("Category")
    item_type = relationship("ItemType")
    images = relationship("ItemImage", back_populates="item", cascade="all, delete-orphan", order_by="ItemImage.position")
