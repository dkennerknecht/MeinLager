from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ModelBase, TimestampMixin


class AiTrainingRunStatus(StrEnum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"


class AiTrainingSample(ModelBase, TimestampMixin):
    __tablename__ = "ai_training_samples"

    count: Mapped[int] = mapped_column(Integer, index=True)
    image_path: Mapped[str] = mapped_column(String(1024))
    original_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    file_size_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)


class AiTrainingRun(ModelBase, TimestampMixin):
    __tablename__ = "ai_training_runs"

    status: Mapped[AiTrainingRunStatus] = mapped_column(
        Enum(AiTrainingRunStatus, name="ai_training_run_status"),
        default=AiTrainingRunStatus.PENDING,
        index=True,
    )
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    gate_exact_min: Mapped[float] = mapped_column(Float, default=0.95)
    gate_passed: Mapped[Optional[bool]] = mapped_column(nullable=True)
    promoted: Mapped[bool] = mapped_column(default=False)
    active_model_path: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    candidate_model_path: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    report_path: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    summary_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
