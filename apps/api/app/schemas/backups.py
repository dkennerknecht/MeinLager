from datetime import datetime

from pydantic import BaseModel


class BackupSnapshotResponse(BaseModel):
    id: str
    kind: str
    status: str
    file_path: str | None = None
    file_size_bytes: int | None = None
    sha256: str | None = None
    created_at: datetime
    completed_at: datetime | None = None
    created_by_user_id: str | None = None
    source_snapshot_id: str | None = None
    summary_json: dict | None = None
    error_message: str | None = None


class CreateBackupResponse(BaseModel):
    snapshot: BackupSnapshotResponse


class RestoreRunResponse(BaseModel):
    id: str
    target_snapshot_id: str
    pre_restore_snapshot_id: str | None = None
    status: str
    started_at: datetime | None = None
    completed_at: datetime | None = None
    triggered_by_user_id: str | None = None
    error_message: str | None = None


class StartRestoreResponse(BaseModel):
    restore_run: RestoreRunResponse

