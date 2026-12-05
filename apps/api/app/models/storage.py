from __future__ import annotations

from typing import Optional

from sqlalchemy import CheckConstraint, ForeignKey, ForeignKeyConstraint, Index, JSON, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class StorageLocation(ModelBase, TimestampMixin):
    __tablename__ = "storage_locations"

    name: Mapped[str] = mapped_column(String(120))
    code: Mapped[Optional[str]] = mapped_column(String(80), unique=True, nullable=True)


class StorageShelf(ModelBase, TimestampMixin):
    __tablename__ = "storage_shelves"
    __table_args__ = (UniqueConstraint("location_id", "code", name="uq_storage_shelf_location_code"),)

    location_id: Mapped[str] = mapped_column(ForeignKey("storage_locations.id", ondelete="CASCADE"))
    code: Mapped[str] = mapped_column(String(80))
    label: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    layout_blocks: Mapped[Optional[list[dict[str, int]]]] = mapped_column(JSON, nullable=True)

    location = relationship("StorageLocation")


class StorageDrawer(ModelBase, TimestampMixin):
    __tablename__ = "storage_drawers"
    __table_args__ = (
        UniqueConstraint("shelf_id", "code", name="uq_storage_drawer_shelf_code"),
        UniqueConstraint("id", "shelf_id", name="uq_storage_drawer_id_shelf"),
    )

    shelf_id: Mapped[str] = mapped_column(ForeignKey("storage_shelves.id", ondelete="CASCADE"))
    code: Mapped[str] = mapped_column(String(80))
    label: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    shelf = relationship("StorageShelf")


class StorageBin(ModelBase, TimestampMixin):
    __tablename__ = "storage_bins"
    __table_args__ = (
        UniqueConstraint("drawer_id", "code", name="uq_storage_bin_drawer_code"),
        Index(
            "uq_storage_bin_shelf_code", "shelf_id", "code", unique=True,
            postgresql_where=text("drawer_id IS NULL"), sqlite_where=text("drawer_id IS NULL"),
        ),
        CheckConstraint("shelf_id IS NOT NULL OR drawer_id IS NOT NULL", name="ck_storage_bin_has_parent"),
        ForeignKeyConstraint(
            ["drawer_id", "shelf_id"], ["storage_drawers.id", "storage_drawers.shelf_id"],
            name="fk_storage_bin_drawer_shelf", ondelete="CASCADE",
        ),
    )

    drawer_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_drawers.id", ondelete="CASCADE"), nullable=True)
    shelf_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_shelves.id", ondelete="CASCADE"), nullable=True)
    code: Mapped[str] = mapped_column(String(80))
    label: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    drawer = relationship("StorageDrawer", foreign_keys=[drawer_id])
    shelf = relationship("StorageShelf")


class ItemStorageAssignment(ModelBase, TimestampMixin):
    __tablename__ = "item_storage_assignments"

    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), unique=True)
    location_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_locations.id"), nullable=True)
    shelf_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_shelves.id"), nullable=True)
    drawer_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_drawers.id"), nullable=True)
    bin_id: Mapped[Optional[str]] = mapped_column(ForeignKey("storage_bins.id"), nullable=True)

    item = relationship("Item")
    location = relationship("StorageLocation")
    shelf = relationship("StorageShelf")
    drawer = relationship("StorageDrawer")
    bin = relationship("StorageBin")
