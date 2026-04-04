from __future__ import annotations

from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, Enum, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ModelBase, TimestampMixin


class AiCountRunStatus(StrEnum):
    CREATED = "CREATED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class AiCountRun(ModelBase, TimestampMixin):
    __tablename__ = "ai_count_runs"

    item_id: Mapped[Optional[str]] = mapped_column(ForeignKey("items.id"), nullable=True)
    inventory_session_row_id: Mapped[Optional[str]] = mapped_column(ForeignKey("inventory_session_rows.id"), nullable=True)
    source_image_path: Mapped[str] = mapped_column(String(512))
    result_count: Mapped[Optional[int]] = mapped_column(nullable=True)
    confidence: Mapped[Optional[float]] = mapped_column(nullable=True)
    grouped_result_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    raw_provider_response_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    status: Mapped[AiCountRunStatus] = mapped_column(
        Enum(AiCountRunStatus, name="ai_count_run_status"), default=AiCountRunStatus.CREATED
    )
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
