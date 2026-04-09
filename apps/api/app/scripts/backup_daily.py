from app.core.database import SessionLocal
from app.services.backup_restore_service import BackupRestoreService


def main() -> None:
    db = SessionLocal()
    try:
        snapshot = BackupRestoreService(db).create_scheduled_backup_sync()
        print(f"backup_id={snapshot.id} status={snapshot.status.value} file_path={snapshot.file_path or '-'}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
