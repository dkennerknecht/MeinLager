from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ModelBase, TimestampMixin


class CaptureDraft(ModelBase, TimestampMixin):
    __tablename__ = "capture_drafts"
    __table_args__ = (
        CheckConstraint("target_kind IN ('drawer', 'shelf')", name="ck_capture_draft_target"),
        CheckConstraint(
            "suggestion_status IN ('disabled', 'queued', 'processing', 'suggested', 'unknown', 'failed')",
            name="ck_capture_draft_suggestion",
        ),
        Index("ix_capture_draft_user_created", "owner_id", "created_at"),
        Index("ix_capture_draft_queue", "suggestion_status", "created_at"),
    )

    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    target_kind: Mapped[str] = mapped_column(String(12))
    target_id: Mapped[str] = mapped_column(String(36))
    target_label: Mapped[str] = mapped_column(String(400))
    photo_path: Mapped[str | None] = mapped_column(String(512))
    photo_size: Mapped[int] = mapped_column(BigInteger)
    suggestion_status: Mapped[str] = mapped_column(String(12))
    suggested_title: Mapped[str | None] = mapped_column(String(255))
    suggestion_claim: Mapped[str | None] = mapped_column(String(36))
    suggestion_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published_item_id: Mapped[str | None] = mapped_column(ForeignKey("items.id", ondelete="SET NULL"))
