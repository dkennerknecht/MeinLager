from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.backups import BackupSnapshotResponse, CreateBackupResponse, RestoreRunResponse, StartRestoreResponse
from app.services.backup_restore_service import BackupRestoreService

router = APIRouter(prefix="/api/v1/admin/backups", tags=["admin-backups"])


def _to_snapshot_schema(snapshot) -> BackupSnapshotResponse:
    return BackupSnapshotResponse(
        id=str(snapshot.id),
        kind=snapshot.kind.value,
        status=snapshot.status.value,
        file_path=snapshot.file_path,
        file_size_bytes=snapshot.file_size_bytes,
        sha256=snapshot.sha256,
        created_at=snapshot.created_at,
        completed_at=snapshot.completed_at,
        created_by_user_id=str(snapshot.created_by_user_id) if snapshot.created_by_user_id else None,
        source_snapshot_id=str(snapshot.source_snapshot_id) if snapshot.source_snapshot_id else None,
        summary_json=snapshot.summary_json,
        error_message=snapshot.error_message,
    )


def _to_restore_schema(restore_run) -> RestoreRunResponse:
    return RestoreRunResponse(
        id=str(restore_run.id),
        target_snapshot_id=str(restore_run.target_snapshot_id),
        pre_restore_snapshot_id=str(restore_run.pre_restore_snapshot_id) if restore_run.pre_restore_snapshot_id else None,
        status=restore_run.status.value,
        started_at=restore_run.started_at,
        completed_at=restore_run.completed_at,
        triggered_by_user_id=str(restore_run.triggered_by_user_id) if restore_run.triggered_by_user_id else None,
        error_message=restore_run.error_message,
    )


@router.get("", response_model=list[BackupSnapshotResponse])
def list_backups(db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    service = BackupRestoreService(db)
    return [_to_snapshot_schema(snapshot) for snapshot in service.list_snapshots()]


@router.post("", response_model=CreateBackupResponse)
def start_manual_backup(db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    snapshot = BackupRestoreService(db).start_manual_backup(actor_user)
    return CreateBackupResponse(snapshot=_to_snapshot_schema(snapshot))


@router.get("/{snapshot_id}", response_model=BackupSnapshotResponse)
def get_backup(snapshot_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    snapshot = BackupRestoreService(db).get_snapshot(snapshot_id)
    return _to_snapshot_schema(snapshot)


@router.get("/{snapshot_id}/download")
def download_backup(snapshot_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    snapshot_path = BackupRestoreService(db).get_snapshot_download_path(snapshot_id)
    return FileResponse(
        path=snapshot_path,
        filename=Path(snapshot_path).name,
        media_type="application/x-tar",
    )


@router.post("/{snapshot_id}/restore", response_model=StartRestoreResponse)
def start_restore(snapshot_id: str, db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    restore_run = BackupRestoreService(db).start_restore(snapshot_id, actor_user)
    return StartRestoreResponse(restore_run=_to_restore_schema(restore_run))


@router.get("/restore-runs/{run_id}", response_model=RestoreRunResponse)
def get_restore_run(run_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    restore_run = BackupRestoreService(db).get_restore_run(run_id)
    return _to_restore_schema(restore_run)
