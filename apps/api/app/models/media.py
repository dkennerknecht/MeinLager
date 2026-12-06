from __future__ import annotations

from datetime import datetime

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import ModelBase, TimestampMixin


class ItemImage(ModelBase, TimestampMixin):
    __tablename__ = "item_images"

    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    file_name: Mapped[str] = mapped_column(String(255))
    original_name: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(120))
    file_size: Mapped[int] = mapped_column(BigInteger)
    relative_path: Mapped[str] = mapped_column(String(512))
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_by_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    item = relationship("Item", back_populates="images")
    edit: Mapped[ItemImageEdit | None] = relationship(cascade="all, delete-orphan", passive_deletes=True)

    @property
    def display_url(self) -> str:
        edit = self.edit
        path = edit.relative_path if edit and edit.preferred and edit.status == "ready" else None
        return f"/uploads/{path or self.relative_path}"


class ItemImageEdit(TimestampMixin, Base):
    __tablename__ = "item_image_edits"
    __table_args__ = (
        CheckConstraint("status IN ('queued', 'processing', 'ready', 'failed')", name="ck_item_image_edit_status"),
        Index("ix_item_image_edit_queue", "status", "created_at"),
    )

    image_id: Mapped[str] = mapped_column(ForeignKey("item_images.id", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(String(12))
    relative_path: Mapped[str | None] = mapped_column(String(512))
    model: Mapped[str] = mapped_column(String(100))
    attempt_id: Mapped[str] = mapped_column(String(36))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error_code: Mapped[str | None] = mapped_column(String(32))
    preferred: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    framed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    uncropped_path: Mapped[str | None] = mapped_column(String(512))
