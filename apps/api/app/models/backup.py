from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, BigInteger, Boolean, DateTime, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import ModelBase, TimestampMixin


class BackupSnapshotKind(StrEnum):
    MANUAL = "MANUAL"
    SCHEDULED = "SCHEDULED"
    PRE_RESTORE = "PRE_RESTORE"


class BackupSnapshotStatus(StrEnum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"


class RestoreRunStatus(StrEnum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"


class BackupSnapshot(ModelBase, TimestampMixin):
    __tablename__ = "backup_snapshots"

    kind: Mapped[BackupSnapshotKind] = mapped_column(Enum(BackupSnapshotKind, name="backup_snapshot_kind"), index=True)
    status: Mapped[BackupSnapshotStatus] = mapped_column(
        Enum(BackupSnapshotStatus, name="backup_snapshot_status"),
        default=BackupSnapshotStatus.PENDING,
        index=True,
    )
    file_path: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    file_size_bytes: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
    source_snapshot_id: Mapped[Optional[str]] = mapped_column(ForeignKey("backup_snapshots.id"), nullable=True)
    summary_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class RestoreRun(ModelBase, TimestampMixin):
    __tablename__ = "restore_runs"

    target_snapshot_id: Mapped[str] = mapped_column(ForeignKey("backup_snapshots.id"))
    pre_restore_snapshot_id: Mapped[Optional[str]] = mapped_column(ForeignKey("backup_snapshots.id"), nullable=True)
    status: Mapped[RestoreRunStatus] = mapped_column(
        Enum(RestoreRunStatus, name="restore_run_status"),
        default=RestoreRunStatus.PENDING,
        index=True,
    )
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    triggered_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class BackupOperationLock(Base, TimestampMixin):
    __tablename__ = "backup_operation_locks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    operation: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    operation_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    locked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
