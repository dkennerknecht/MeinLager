from __future__ import annotations

import hashlib
import json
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


class BackupRestoreService:
    _lock_row_id = 1
    _lock_stale_after = timedelta(hours=6)
    _manifest_schema_version = 1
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
                self._release_operation_lock()
                self.db.commit()
            self.db.refresh(snapshot)
            return snapshot

        try:
            self._spawn_backup_thread(snapshot.id)
        except Exception as error:  # noqa: BLE001
            snapshot = self.get_snapshot(snapshot.id)
            snapshot.status = BackupSnapshotStatus.FAILED
            snapshot.completed_at = datetime.now(UTC)
            snapshot.error_message = str(error)
            self._release_operation_lock()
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
            self.db.refresh(snapshot)
            self._run_backup(snapshot.id)
        finally:
            self._release_operation_lock()
            self.db.commit()

        self.db.refresh(snapshot)
        return snapshot

    def start_restore(self, target_snapshot_id: str, actor_user: User | None) -> RestoreRun:
        target_snapshot = self.get_snapshot(target_snapshot_id)
        if target_snapshot.status != BackupSnapshotStatus.SUCCESS:
            raise api_error(409, "BACKUP_SNAPSHOT_NOT_READY", "Selected backup snapshot is not restorable.")

        restore_run = RestoreRun(
            target_snapshot_id=target_snapshot_id,
            status=RestoreRunStatus.RUNNING,
            started_at=datetime.now(UTC),
            triggered_by_user_id=actor_user.id if actor_user else None,
        )
        try:
            self.db.add(restore_run)
            self.db.flush()
            self._acquire_operation_lock(operation="RESTORE", operation_id=restore_run.id)
            self.audit_service.log_event(
                entity_type="restore_run",
                entity_id=restore_run.id,
                action="RESTORE_STARTED",
                actor_user_id=restore_run.triggered_by_user_id,
                title="Restore gestartet",
                description=f"Restore aus Snapshot {target_snapshot_id} wurde gestartet.",
            )
            self.db.commit()
            self.db.refresh(restore_run)
        except Exception:
            self.db.rollback()
            raise

        if not self._run_workers_async():
            try:
                self._run_restore(restore_run.id)
            finally:
                self._release_operation_lock()
                self.db.commit()
            self.db.refresh(restore_run)
            return restore_run

        try:
            self._spawn_restore_thread(restore_run.id)
        except Exception as error:  # noqa: BLE001
            restore_run = self.get_restore_run(restore_run.id)
            restore_run.status = RestoreRunStatus.FAILED
            restore_run.completed_at = datetime.now(UTC)
            restore_run.error_message = str(error)
            self._release_operation_lock()
            self.db.commit()
            raise api_error(500, "RESTORE_THREAD_START_FAILED", "Restore worker could not be started.")
        return restore_run

    def _spawn_backup_thread(self, snapshot_id: str) -> None:
        thread = threading.Thread(target=self._run_backup_thread, args=(snapshot_id,), daemon=True)
        thread.start()

    def _spawn_restore_thread(self, restore_run_id: str) -> None:
        thread = threading.Thread(target=self._run_restore_thread, args=(restore_run_id,), daemon=True)
        thread.start()

    @classmethod
    def _run_backup_thread(cls, snapshot_id: str) -> None:
        db = SessionLocal()
        service = cls(db)
        try:
            service._run_backup(snapshot_id)
        finally:
            service._release_operation_lock()
            db.commit()
            db.close()

    @classmethod
    def _run_restore_thread(cls, restore_run_id: str) -> None:
        db = SessionLocal()
        service = cls(db)
        try:
            service._run_restore(restore_run_id)
        finally:
            service._release_operation_lock()
            db.commit()
            db.close()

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
            self._prune_old_snapshots()
            self.db.commit()
        except Exception as error:  # noqa: BLE001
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

    def _run_restore(self, restore_run_id: str) -> None:
        restore_run = self.db.get(RestoreRun, restore_run_id)
        if not restore_run:
            return

        target_snapshot = self.db.get(BackupSnapshot, restore_run.target_snapshot_id)
        if not target_snapshot:
            restore_run.status = RestoreRunStatus.FAILED
            restore_run.completed_at = datetime.now(UTC)
            restore_run.error_message = "Target snapshot not found."
            self.audit_service.log_event(
                entity_type="restore_run",
                entity_id=restore_run.id,
                action="RESTORE_FAILED",
                actor_user_id=restore_run.triggered_by_user_id,
                title="Restore fehlgeschlagen",
                description="Ziel-Snapshot wurde nicht gefunden.",
            )
            self.db.commit()
            return

        pre_restore_snapshot = BackupSnapshot(
            kind=BackupSnapshotKind.PRE_RESTORE,
            status=BackupSnapshotStatus.RUNNING,
            created_by_user_id=restore_run.triggered_by_user_id,
            source_snapshot_id=target_snapshot.id,
        )
        self.db.add(pre_restore_snapshot)
        self.db.flush()
        restore_run.pre_restore_snapshot_id = pre_restore_snapshot.id
        self.audit_service.log_event(
            entity_type="backup_snapshot",
            entity_id=pre_restore_snapshot.id,
            action="BACKUP_PRE_RESTORE_STARTED",
            actor_user_id=restore_run.triggered_by_user_id,
            title="Pre-Restore-Backup gestartet",
            description=f"Automatisches Backup vor Restore aus Snapshot {target_snapshot.id}.",
            meta={"source_snapshot_id": target_snapshot.id},
        )
        self.db.commit()

        try:
            pre_restore_artifact = self._build_snapshot_artifact(BackupSnapshotKind.PRE_RESTORE)
            pre_restore_snapshot.file_path = pre_restore_artifact["file_path"]
            pre_restore_snapshot.file_size_bytes = pre_restore_artifact["file_size_bytes"]
            pre_restore_snapshot.sha256 = pre_restore_artifact["sha256"]
            pre_restore_snapshot.summary_json = pre_restore_artifact["summary_json"]
            pre_restore_snapshot.error_message = None
            pre_restore_snapshot.status = BackupSnapshotStatus.SUCCESS
            pre_restore_snapshot.completed_at = datetime.now(UTC)
            self.audit_service.log_event(
                entity_type="backup_snapshot",
                entity_id=pre_restore_snapshot.id,
                action="BACKUP_COMPLETED",
                actor_user_id=pre_restore_snapshot.created_by_user_id,
                title="Pre-Restore-Backup abgeschlossen",
                description="Automatisches Backup vor Restore wurde erfolgreich erstellt.",
            )
            self.db.commit()
        except Exception as error:  # noqa: BLE001
            pre_restore_snapshot.status = BackupSnapshotStatus.FAILED
            pre_restore_snapshot.completed_at = datetime.now(UTC)
            pre_restore_snapshot.error_message = str(error)
            restore_run.status = RestoreRunStatus.FAILED
            restore_run.completed_at = datetime.now(UTC)
            restore_run.error_message = f"Pre-restore backup failed: {error}"
            self.audit_service.log_event(
                entity_type="restore_run",
                entity_id=restore_run.id,
                action="RESTORE_FAILED",
                actor_user_id=restore_run.triggered_by_user_id,
                title="Restore fehlgeschlagen",
                description="Pre-Restore-Backup konnte nicht erstellt werden.",
                meta={"error": str(error)},
            )
            self.db.commit()
            return

        try:
            self._restore_snapshot(target_snapshot)
            restore_run.status = RestoreRunStatus.SUCCESS
            restore_run.completed_at = datetime.now(UTC)
            restore_run.error_message = None
            self.audit_service.log_event(
                entity_type="restore_run",
                entity_id=restore_run.id,
                action="RESTORE_SUCCEEDED",
                actor_user_id=restore_run.triggered_by_user_id,
                title="Restore abgeschlossen",
                description=f"Restore aus Snapshot {target_snapshot.id} wurde erfolgreich abgeschlossen.",
                meta={"pre_restore_snapshot_id": pre_restore_snapshot.id},
            )
            self.db.commit()
        except Exception as error:  # noqa: BLE001
            restore_run.status = RestoreRunStatus.FAILED
            restore_run.completed_at = datetime.now(UTC)
            restore_run.error_message = str(error)
            self.audit_service.log_event(
                entity_type="restore_run",
                entity_id=restore_run.id,
                action="RESTORE_FAILED",
                actor_user_id=restore_run.triggered_by_user_id,
                title="Restore fehlgeschlagen",
                description="Restore konnte nicht abgeschlossen werden.",
                meta={"error": str(error)},
            )
            self.db.commit()

    def _build_snapshot_artifact(self, kind: BackupSnapshotKind) -> dict[str, Any]:
        now = datetime.now(UTC)
        workspace = Path(tempfile.mkdtemp(prefix="backup_", dir=str(self.backup_root)))
        try:
            db_dump_path = workspace / "db.dump"
            uploads_tar_path = workspace / "uploads.tar"
            manifest_path = workspace / "manifest.json"

            self._create_database_dump(db_dump_path)
            self._create_uploads_archive(uploads_tar_path)

            db_sha = self._hash_file(db_dump_path)
            uploads_sha = self._hash_file(uploads_tar_path)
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

            with tarfile.open(snapshot_path, "w") as tar:
                tar.add(db_dump_path, arcname="db.dump")
                tar.add(uploads_tar_path, arcname="uploads.tar")
                tar.add(manifest_path, arcname="manifest.json")

            return {
                "file_path": str(snapshot_path.relative_to(self.backup_root)),
                "file_size_bytes": snapshot_path.stat().st_size,
                "sha256": self._hash_file(snapshot_path),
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

    def _restore_snapshot(self, snapshot: BackupSnapshot) -> None:
        if snapshot.status != BackupSnapshotStatus.SUCCESS or not snapshot.file_path:
            raise RuntimeError("Snapshot is not restorable.")

        snapshot_path = self._resolve_snapshot_file(snapshot.file_path)
        if not snapshot_path.exists():
            raise RuntimeError("Snapshot file not found.")
        if snapshot.sha256 and self._hash_file(snapshot_path) != snapshot.sha256:
            raise RuntimeError("Snapshot checksum mismatch.")

        restore_workspace = Path(tempfile.mkdtemp(prefix="restore_", dir=str(self.backup_root)))
        try:
            db_dump_path, uploads_tar_path = self._unpack_and_verify_snapshot(snapshot_path, restore_workspace)
            self._restore_database(db_dump_path)
            self._restore_uploads(uploads_tar_path)
        finally:
            shutil.rmtree(restore_workspace, ignore_errors=True)

    def _create_database_dump(self, destination: Path) -> None:
        if self._database_backend_name() != "postgresql":
            destination.write_bytes(b"non-postgres-dump")
            return
        database_url = make_url(settings.database_url)

        command = ["pg_dump", "-Fc", "-f", str(destination)]
        if database_url.host:
            command.extend(["-h", database_url.host])
        if database_url.port:
            command.extend(["-p", str(database_url.port)])
        if database_url.username:
            command.extend(["-U", database_url.username])
        if database_url.database:
            command.append(database_url.database)

        self._run_command(command, env={"PGPASSWORD": database_url.password} if database_url.password else None)

    def _restore_database(self, db_dump_path: Path) -> None:
        if self._database_backend_name() != "postgresql":
            return
        database_url = make_url(settings.database_url)

        command = [
            "pg_restore",
            "--clean",
            "--if-exists",
            "--no-owner",
            "--no-privileges",
        ]
        if database_url.host:
            command.extend(["-h", database_url.host])
        if database_url.port:
            command.extend(["-p", str(database_url.port)])
        if database_url.username:
            command.extend(["-U", database_url.username])
        if database_url.database:
            command.extend(["-d", database_url.database])
        command.append(str(db_dump_path))

        self._run_command(command, env={"PGPASSWORD": database_url.password} if database_url.password else None)

    def _create_uploads_archive(self, destination: Path) -> None:
        with tarfile.open(destination, "w") as tar:
            if not self.upload_root.exists():
                return
            for child in sorted(self.upload_root.iterdir(), key=lambda entry: entry.name):
                tar.add(child, arcname=child.name)

    def _unpack_and_verify_snapshot(self, snapshot_path: Path, workspace: Path) -> tuple[Path, Path]:
        db_dump_path = workspace / "db.dump"
        uploads_tar_path = workspace / "uploads.tar"

        with tarfile.open(snapshot_path, "r") as tar:
            manifest_member = self._find_member(tar, "manifest.json")
            if manifest_member is None:
                raise RuntimeError("Snapshot manifest not found.")
            manifest_bytes = tar.extractfile(manifest_member)
            if manifest_bytes is None:
                raise RuntimeError("Snapshot manifest could not be read.")
            manifest = json.loads(manifest_bytes.read().decode("utf-8"))
            if manifest.get("schema_version") != self._manifest_schema_version:
                raise RuntimeError("Snapshot schema version is not supported.")

            for file_name, destination in (("db.dump", db_dump_path), ("uploads.tar", uploads_tar_path)):
                member = self._find_member(tar, file_name)
                if member is None:
                    raise RuntimeError(f"Required snapshot file missing: {file_name}.")
                source_file = tar.extractfile(member)
                if source_file is None:
                    raise RuntimeError(f"Snapshot file could not be read: {file_name}.")

                digest = hashlib.sha256()
                with source_file, destination.open("wb") as target:
                    while chunk := source_file.read(1024 * 1024):
                        digest.update(chunk)
                        target.write(chunk)

                expected_sha = manifest.get("components", {}).get(file_name, {}).get("sha256")
                if expected_sha and digest.hexdigest() != expected_sha:
                    raise RuntimeError(f"Checksum mismatch for {file_name}.")

        return db_dump_path, uploads_tar_path

    def _restore_uploads(self, uploads_tar_path: Path) -> None:
        parent_dir = self.upload_root.parent
        parent_dir.mkdir(parents=True, exist_ok=True)
        temporary_root = Path(tempfile.mkdtemp(prefix=".restore_uploads_", dir=str(parent_dir)))
        incoming_dir = temporary_root / "incoming"
        incoming_dir.mkdir(parents=True, exist_ok=True)

        with tarfile.open(uploads_tar_path, "r") as tar:
            self._safe_extract_tar(tar, incoming_dir)

        previous_dir = temporary_root / "previous"
        try:
            if self.upload_root.exists():
                self.upload_root.rename(previous_dir)
            incoming_dir.rename(self.upload_root)
            if previous_dir.exists():
                shutil.rmtree(previous_dir, ignore_errors=True)
        except Exception:  # noqa: BLE001
            if previous_dir.exists() and not self.upload_root.exists():
                previous_dir.rename(self.upload_root)
            raise
        finally:
            shutil.rmtree(temporary_root, ignore_errors=True)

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

        lock_row.is_locked = True
        lock_row.operation = operation
        lock_row.operation_id = operation_id
        lock_row.locked_at = now
        self.db.flush()

    def _release_operation_lock(self) -> None:
        lock_row = self.db.get(BackupOperationLock, self._lock_row_id)
        if not lock_row:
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

    def _hash_file(self, file_path: Path) -> str:
        digest = hashlib.sha256()
        with file_path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    def _run_command(self, command: list[str], env: dict[str, str | None] | None = None) -> None:
        merged_env = os.environ.copy()
        if env:
            merged_env.update({key: value for key, value in env.items() if value is not None})
        result = subprocess.run(command, capture_output=True, text=True, check=False, env=merged_env)
        if result.returncode == 0:
            return
        stderr = (result.stderr or "").strip()
        stdout = (result.stdout or "").strip()
        raise RuntimeError(stderr or stdout or "Command failed.")

    def _find_member(self, tar: tarfile.TarFile, file_name: str) -> tarfile.TarInfo | None:
        for member in tar.getmembers():
            if Path(member.name).name == file_name:
                return member
        return None

    def _safe_extract_tar(self, tar: tarfile.TarFile, destination: Path) -> None:
        destination_resolved = destination.resolve()
        for member in tar.getmembers():
            target_path = (destination / member.name).resolve()
            if not target_path.is_relative_to(destination_resolved):
                raise RuntimeError("Archive contains invalid path.")
        tar.extractall(path=destination)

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
