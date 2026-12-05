import argparse
import sys

from app.core.database import SessionLocal
from app.models.backup import BackupSnapshotStatus
from app.services.backup_restore_service import BackupRestoreService


def main() -> int:
    parser = argparse.ArgumentParser(description="Create a scheduled local backup.")
    parser.add_argument("--machine-readable", action="store_true")
    args = parser.parse_args()
    try:
        with SessionLocal() as db:
            snapshot = BackupRestoreService(db).create_scheduled_backup_sync()
            if snapshot.status != BackupSnapshotStatus.SUCCESS or not snapshot.file_path or not snapshot.sha256:
                print(f"backup_id={snapshot.id} status={snapshot.status.value} error={snapshot.error_message}", file=sys.stderr)
                return 1
            if args.machine_readable:
                print(f"{snapshot.file_path}\t{snapshot.sha256}")
            else:
                print(f"backup_id={snapshot.id} status=SUCCESS file_path={snapshot.file_path} sha256={snapshot.sha256}")
            return 0
    except Exception as error:
        print(f"Scheduled backup failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
