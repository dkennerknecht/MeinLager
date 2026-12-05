export type BackupSnapshotKind = "MANUAL" | "SCHEDULED" | "PRE_RESTORE";
export type BackupSnapshotStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED";

export type BackupSnapshot = {
  id: string;
  kind: BackupSnapshotKind;
  status: BackupSnapshotStatus;
  file_path?: string | null;
  file_size_bytes?: number | null;
  sha256?: string | null;
  created_at: string;
  completed_at?: string | null;
  created_by_user_id?: string | null;
  source_snapshot_id?: string | null;
  summary_json?: Record<string, unknown> | null;
  error_message?: string | null;
};

export type CreateBackupResponse = {
  snapshot: BackupSnapshot;
};
