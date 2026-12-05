from __future__ import annotations

import json
import logging
import os
import shutil
import subprocess
import tarfile
import tempfile
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import api_error
from app.models.backup import (
    BackupOperationLock,
    BackupSnapshot,
    BackupSnapshotKind,
    BackupSnapshotStatus,
    RestoreRun,
    RestoreRunStatus,
)
from app.models.user import User
from app.services.audit_service import AuditService
from app.services.backup_archive import SCHEMA_VERSION, hash_file, sync_directory, validate_upload_member

logger = logging.getLogger(__name__)

class BackupRestoreService:
    _lock_row_id = 1
    _lock_stale_after = timedelta(hours=6)
    _manifest_schema_version = SCHEMA_VERSION
    _app_version = "0.1.0"

    def __init__(self, db: Session) -> None:
        self.db = db
        self.audit_service = AuditService(db)
        self.backup_root = Path(settings.backup_dir)
        self.upload_root = Path(settings.upload_dir)
        self.backup_root.mkdir(parents=True, exist_ok=True)

    def list_snapshots(self) -> list[BackupSnapshot]:
        return list(self.db.scalars(select(BackupSnapshot).order_by(BackupSnapshot.created_at.desc())).all())

    def get_snapshot(self, snapshot_id: str) -> BackupSnapshot:
        snapshot = self.db.get(BackupSnapshot, snapshot_id)
        if not snapshot:
            raise api_error(404, "BACKUP_SNAPSHOT_NOT_FOUND", "Backup snapshot not found.")
        return snapshot

    def get_restore_run(self, run_id: str) -> RestoreRun:
        restore_run = self.db.get(RestoreRun, run_id)
        if not restore_run:
            raise api_error(404, "RESTORE_RUN_NOT_FOUND", "Restore run not found.")
        return restore_run

    def get_snapshot_download_path(self, snapshot_id: str) -> Path:
        snapshot = self.get_snapshot(snapshot_id)
        if snapshot.status != BackupSnapshotStatus.SUCCESS or not snapshot.file_path:
            raise api_error(409, "BACKUP_SNAPSHOT_NOT_READY", "Selected backup snapshot is not available for download.")
        path = self._resolve_snapshot_file(snapshot.file_path)
        if not path.exists():
            raise api_error(404, "BACKUP_FILE_NOT_FOUND", "Backup file not found on server.")
        return path

    def start_manual_backup(self, actor_user: User | None) -> BackupSnapshot:
        snapshot = BackupSnapshot(
            kind=BackupSnapshotKind.MANUAL,
            status=BackupSnapshotStatus.RUNNING,
            created_by_user_id=actor_user.id if actor_user else None,
        )
        try:
            self.db.add(snapshot)
            self.db.flush()
            self._acquire_operation_lock(operation="BACKUP", operation_id=snapshot.id)
            self.audit_service.log_event(
                entity_type="backup_snapshot",
                entity_id=snapshot.id,
                action="BACKUP_MANUAL_STARTED",
                actor_user_id=snapshot.created_by_user_id,
                title="Backup gestartet",
                description="Manuelles Server-Backup wurde gestartet.",
            )
            self.db.commit()
            self.db.refresh(snapshot)
        except Exception:
            self.db.rollback()
            raise

        if not self._run_workers_async():
            try:
                self._run_backup(snapshot.id)
            finally:
                self._finish_operation(snapshot.id)
            self.db.refresh(snapshot)
            return snapshot

        try:
            self._spawn_backup_thread(snapshot.id)
        except Exception as error:  # noqa: BLE001
            snapshot = self.get_snapshot(snapshot.id)
            snapshot.status = BackupSnapshotStatus.FAILED
            snapshot.completed_at = datetime.now(UTC)
            snapshot.error_message = str(error)
            self._release_operation_lock(snapshot.id)
            self.db.commit()
            raise api_error(500, "BACKUP_THREAD_START_FAILED", "Backup worker could not be started.")
        return snapshot

    def create_scheduled_backup_sync(self) -> BackupSnapshot:
        snapshot = BackupSnapshot(
            kind=BackupSnapshotKind.SCHEDULED,
            status=BackupSnapshotStatus.RUNNING,
            created_by_user_id=None,
        )
        try:
            self.db.add(snapshot)
            self.db.flush()
            self._acquire_operation_lock(operation="BACKUP", operation_id=snapshot.id)
            self.audit_service.log_event(
                entity_type="backup_snapshot",
                entity_id=snapshot.id,
                action="BACKUP_SCHEDULED_STARTED",
                actor_user_id=None,
                title="Geplantes Backup gestartet",
                description="Tägliches Server-Backup wurde gestartet.",
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        snapshot_id = snapshot.id
        try:
            self._run_backup(snapshot_id)
        finally:
            self._finish_operation(snapshot_id)

        self.db.refresh(snapshot)
        return snapshot

    def _spawn_backup_thread(self, snapshot_id: str) -> None:
        thread = threading.Thread(target=self._run_backup_thread, args=(snapshot_id,), daemon=True)
        thread.start()

    @classmethod
    def _run_backup_thread(cls, snapshot_id: str) -> None:
        with SessionLocal() as db:
            service = cls(db)
            try:
                service._run_backup(snapshot_id)
            finally:
                service._finish_operation(snapshot_id)

    def _run_backup(self, snapshot_id: str) -> None:
        snapshot = self.db.get(BackupSnapshot, snapshot_id)
        if not snapshot:
            return

        try:
            artifact = self._build_snapshot_artifact(snapshot.kind)
            snapshot.file_path = artifact["file_path"]
            snapshot.file_size_bytes = artifact["file_size_bytes"]
            snapshot.sha256 = artifact["sha256"]
            snapshot.summary_json = artifact["summary_json"]
            snapshot.error_message = None
            snapshot.status = BackupSnapshotStatus.SUCCESS
            snapshot.completed_at = datetime.now(UTC)
            self.audit_service.log_event(
                entity_type="backup_snapshot",
                entity_id=snapshot.id,
                action="BACKUP_COMPLETED",
                actor_user_id=snapshot.created_by_user_id,
                title="Backup abgeschlossen",
                description="Backup wurde erfolgreich erstellt.",
                meta={"file_path": snapshot.file_path, "file_size_bytes": snapshot.file_size_bytes},
            )
            self.db.commit()
        except Exception as error:  # noqa: BLE001
            self.db.rollback()
            snapshot.status = BackupSnapshotStatus.FAILED
            snapshot.completed_at = datetime.now(UTC)
            snapshot.error_message = str(error)
            self.audit_service.log_event(
                entity_type="backup_snapshot",
                entity_id=snapshot.id,
                action="BACKUP_FAILED",
                actor_user_id=snapshot.created_by_user_id,
                title="Backup fehlgeschlagen",
                description="Backup konnte nicht abgeschlossen werden.",
                meta={"error": str(error)},
            )
            self.db.commit()
            return

        try:
            self._prune_old_snapshots()
            self.db.commit()
        except Exception:
            self.db.rollback()
            logger.exception("Backup succeeded, but retention cleanup failed")

    def _build_snapshot_artifact(self, kind: BackupSnapshotKind) -> dict[str, Any]:
        now = datetime.now(UTC)
        workspace = Path(tempfile.mkdtemp(prefix="backup_", dir=str(self.backup_root)))
        try:
            db_dump_path = workspace / "db.dump"
            uploads_tar_path = workspace / "uploads.tar"
            manifest_path = workspace / "manifest.json"

            self._create_database_dump(db_dump_path)
            self._create_uploads_archive(uploads_tar_path)

            db_sha = hash_file(db_dump_path)
            uploads_sha = hash_file(uploads_tar_path)
            db_size = db_dump_path.stat().st_size
            uploads_size = uploads_tar_path.stat().st_size

            manifest = {
                "schema_version": self._manifest_schema_version,
                "generated_at": now.isoformat(),
                "kind": kind.value,
                "app_version": self._app_version,
                "components": {
                    "db.dump": {"sha256": db_sha, "size_bytes": db_size},
                    "uploads.tar": {"sha256": uploads_sha, "size_bytes": uploads_size},
                },
            }
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=True, indent=2), encoding="utf-8")

            dated_folder = self.backup_root / now.strftime("%Y/%m/%d")
            dated_folder.mkdir(parents=True, exist_ok=True)
            snapshot_name = f"snapshot_{now.strftime('%Y%m%d_%H%M%S')}_{kind.value.lower()}_{uuid4().hex[:8]}.tar"
            snapshot_path = dated_folder / snapshot_name

            pending_path = workspace / "snapshot.tar"
            pending_path.touch(mode=0o600)
            with tarfile.open(pending_path, "w") as tar:
                tar.add(db_dump_path, arcname="db.dump")
                tar.add(uploads_tar_path, arcname="uploads.tar")
                tar.add(manifest_path, arcname="manifest.json")

            size = pending_path.stat().st_size
            checksum = hash_file(pending_path)
            with pending_path.open("rb") as handle:
                os.fsync(handle.fileno())
            pending_path.rename(snapshot_path)
            for folder in (dated_folder, dated_folder.parent, dated_folder.parent.parent, self.backup_root):
                sync_directory(folder)

            return {
                "file_path": str(snapshot_path.relative_to(self.backup_root)),
                "file_size_bytes": size,
                "sha256": checksum,
                "summary_json": {
                    "kind": kind.value,
                    "schema_version": self._manifest_schema_version,
                    "components": {
                        "db_dump_size_bytes": db_size,
                        "uploads_tar_size_bytes": uploads_size,
                    },
                },
            }
        finally:
            shutil.rmtree(workspace, ignore_errors=True)

    def _create_database_dump(self, destination: Path) -> None:
        if self._database_backend_name() != "postgresql":
            destination.write_bytes(b"non-postgres-dump")
            return
        database_url = make_url(settings.database_url)

        command = [
            "pg_dump", "--no-password", "--exclude-table-data=public.auth_sessions", "-Fc", "-f", str(destination),
        ]
        if database_url.host:
            command.extend(["-h", database_url.host])
        if database_url.port:
            command.extend(["-p", str(database_url.port)])
        if database_url.username:
            command.extend(["-U", database_url.username])
        if database_url.database:
            command.extend(["--dbname", database_url.database])

        self._run_command(command, env={"PGPASSWORD": database_url.password} if database_url.password else None)

    def _create_uploads_archive(self, destination: Path) -> None:
        with tarfile.open(destination, "w") as tar:
            if not self.upload_root.exists():
                if self._database_backend_name() != "postgresql":
                    return
                raise RuntimeError("Uploads directory is missing.")
            for child in sorted(self.upload_root.iterdir(), key=lambda entry: entry.name):
                tar.add(child, arcname=child.name, filter=validate_upload_member)

    def _prune_old_snapshots(self) -> None:
        if settings.backup_retention_days <= 0:
            return

        cutoff = datetime.now(UTC) - timedelta(days=settings.backup_retention_days)
        referenced_ids = {
            snapshot_id
            for snapshot_id in self.db.scalars(select(RestoreRun.target_snapshot_id)).all()
            if snapshot_id
        }
        referenced_ids.update(
            snapshot_id
            for snapshot_id in self.db.scalars(select(RestoreRun.pre_restore_snapshot_id)).all()
            if snapshot_id
        )
        referenced_ids.update(
            snapshot_id
            for snapshot_id in self.db.scalars(select(BackupSnapshot.source_snapshot_id)).all()
            if snapshot_id
        )

        candidates = self.db.scalars(
            select(BackupSnapshot).where(BackupSnapshot.completed_at.is_not(None), BackupSnapshot.completed_at < cutoff)
        ).all()
        for snapshot in candidates:
            if snapshot.id in referenced_ids:
                continue
            if snapshot.file_path:
                snapshot_path = self._resolve_snapshot_file(snapshot.file_path)
                if snapshot_path.exists():
                    snapshot_path.unlink(missing_ok=True)
            self.db.delete(snapshot)

    def _acquire_operation_lock(self, operation: str, operation_id: str) -> None:
        now = datetime.now(UTC)
        lock_row = self.db.execute(
            select(BackupOperationLock).where(BackupOperationLock.id == self._lock_row_id).with_for_update()
        ).scalar_one_or_none()

        if lock_row is None:
            lock_row = BackupOperationLock(id=self._lock_row_id, is_locked=False)
            self.db.add(lock_row)
            self.db.flush()

        locked_at = lock_row.locked_at
        if locked_at is not None and locked_at.tzinfo is None:
            locked_at = locked_at.replace(tzinfo=UTC)
        lock_is_stale = locked_at is not None and now - locked_at > self._lock_stale_after
        if lock_row.is_locked and not lock_is_stale:
            raise api_error(409, "BACKUP_OPERATION_LOCKED", "Another backup or restore operation is already running.")
        if lock_row.is_locked and lock_row.operation == "BACKUP" and lock_row.operation_id:
            previous = self.db.get(BackupSnapshot, lock_row.operation_id)
            if previous and previous.status == BackupSnapshotStatus.RUNNING:
                previous.status = BackupSnapshotStatus.FAILED
                previous.completed_at = now
                previous.error_message = "Backup worker did not finish before its lock expired."

        lock_row.is_locked = True
        lock_row.operation = operation
        lock_row.operation_id = operation_id
        lock_row.locked_at = now
        self.db.flush()

    def _finish_operation(self, operation_id: str) -> None:
        self.db.rollback()
        self._release_operation_lock(operation_id)
        self.db.commit()

    def _release_operation_lock(self, operation_id: str) -> None:
        lock_row = self.db.get(BackupOperationLock, self._lock_row_id, with_for_update=True, populate_existing=True)
        if not lock_row or lock_row.operation_id != operation_id:
            return
        lock_row.is_locked = False
        lock_row.operation = None
        lock_row.operation_id = None
        lock_row.locked_at = None
        self.db.flush()

    def _resolve_snapshot_file(self, file_path: str) -> Path:
        resolved = (self.backup_root / file_path).resolve()
        backup_root_resolved = self.backup_root.resolve()
        if not resolved.is_relative_to(backup_root_resolved):
            raise RuntimeError("Invalid snapshot path.")
        return resolved

    def _run_command(self, command: list[str], env: dict[str, str | None] | None = None) -> None:
        merged_env = os.environ.copy()
        if env:
            merged_env.update({key: value for key, value in env.items() if value is not None})
        result = subprocess.run(command, capture_output=True, text=True, check=False, env=merged_env, timeout=3600)
        if result.returncode == 0:
            return
        stderr = (result.stderr or "").strip()
        stdout = (result.stdout or "").strip()
        raise RuntimeError(stderr or stdout or "Command failed.")

    def _run_workers_async(self) -> bool:
        return self._database_backend_name() == "postgresql"

    def _database_backend_name(self) -> str:
        try:
            bind = self.db.get_bind()
            if bind is not None and bind.dialect and bind.dialect.name:
                return bind.dialect.name
        except Exception:  # noqa: BLE001
            pass
        return make_url(settings.database_url).get_backend_name()
