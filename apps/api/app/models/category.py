from __future__ import annotations

from typing import Optional

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ModelBase, TimestampMixin


class Category(ModelBase, TimestampMixin):
    __tablename__ = "categories"

    name: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    icon_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)


class ItemType(ModelBase, TimestampMixin):
    __tablename__ = "item_types"

    name: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    icon_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
