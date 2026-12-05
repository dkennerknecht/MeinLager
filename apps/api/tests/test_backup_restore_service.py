import json
import tarfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.core.config import settings
from app.models.backup import BackupOperationLock, BackupSnapshot, BackupSnapshotKind, BackupSnapshotStatus
from app.services.backup_archive import stage_archive
from app.services.backup_restore_service import BackupRestoreService


def test_snapshot_artifact_contains_db_dump_uploads_and_manifest(db_session):
    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)
    (upload_root / "sample.txt").write_text("hello", encoding="utf-8")

    snapshot = BackupRestoreService(db_session).create_scheduled_backup_sync()
    assert snapshot.status == BackupSnapshotStatus.SUCCESS
    assert snapshot.file_path
    snapshot_path = Path(settings.backup_dir) / snapshot.file_path
    assert snapshot_path.exists()

    with tarfile.open(snapshot_path, "r") as archive:
        member_names = set(archive.getnames())
        assert {"db.dump", "uploads.tar", "manifest.json"}.issubset(member_names)
        manifest_bytes = archive.extractfile("manifest.json")
        assert manifest_bytes is not None
        manifest = json.loads(manifest_bytes.read().decode("utf-8"))
        assert manifest["schema_version"] == 1
        assert manifest["kind"] == "SCHEDULED"
        assert manifest["components"]["db.dump"]["sha256"]
        assert manifest["components"]["uploads.tar"]["sha256"]


def test_restore_rejects_snapshot_with_checksum_mismatch(db_session, tmp_path):
    service = BackupRestoreService(db_session)
    snapshot = service.create_scheduled_backup_sync()
    assert snapshot.status == BackupSnapshotStatus.SUCCESS
    snapshot_path = Path(settings.backup_dir) / (snapshot.file_path or "")
    snapshot_path.write_bytes(snapshot_path.read_bytes() + b"tampered")

    with pytest.raises(ValueError, match="checksum mismatch"):
        stage_archive(snapshot_path, tmp_path, snapshot.sha256)


def test_blocked_scheduled_backup_does_not_clear_other_workers_lock(db_session):
    service = BackupRestoreService(db_session)
    service._acquire_operation_lock("BACKUP", "another-worker")
    db_session.commit()
    with pytest.raises(Exception, match="BACKUP_OPERATION_LOCKED"):
        service.create_scheduled_backup_sync()
    lock = db_session.get(BackupOperationLock, 1)
    assert lock.is_locked and lock.operation_id == "another-worker"


def test_run_backup_sets_failed_status_and_error_message(db_session, monkeypatch):
    service = BackupRestoreService(db_session)
    snapshot = BackupSnapshot(
        kind=BackupSnapshotKind.MANUAL,
        status=BackupSnapshotStatus.RUNNING,
    )
    db_session.add(snapshot)
    db_session.commit()

    def failing_builder(_kind):
        raise RuntimeError("boom")

    monkeypatch.setattr(service, "_build_snapshot_artifact", failing_builder)
    service._run_backup(snapshot.id)
    db_session.refresh(snapshot)

    assert snapshot.status == BackupSnapshotStatus.FAILED
    assert snapshot.error_message == "boom"
    assert snapshot.completed_at is not None


def test_prune_old_snapshots_removes_expired_artifacts(db_session):
    old_retention_days = settings.backup_retention_days
    settings.backup_retention_days = 1
    try:
        backup_root = Path(settings.backup_dir)
        old_file = backup_root / "old.tar"
        new_file = backup_root / "new.tar"
        old_file.parent.mkdir(parents=True, exist_ok=True)
        old_file.write_bytes(b"old")
        new_file.write_bytes(b"new")

        old_snapshot = BackupSnapshot(
            kind=BackupSnapshotKind.MANUAL,
            status=BackupSnapshotStatus.SUCCESS,
            file_path="old.tar",
            completed_at=datetime.now(UTC) - timedelta(days=2),
        )
        new_snapshot = BackupSnapshot(
            kind=BackupSnapshotKind.MANUAL,
            status=BackupSnapshotStatus.SUCCESS,
            file_path="new.tar",
            completed_at=datetime.now(UTC),
        )
        db_session.add_all([old_snapshot, new_snapshot])
        db_session.commit()

        service = BackupRestoreService(db_session)
        service._prune_old_snapshots()
        db_session.commit()

        assert db_session.get(BackupSnapshot, old_snapshot.id) is None
        assert db_session.get(BackupSnapshot, new_snapshot.id) is not None
        assert not old_file.exists()
        assert new_file.exists()
    finally:
        settings.backup_retention_days = old_retention_days
