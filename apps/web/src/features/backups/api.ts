import { apiFetch } from "@/lib/api";
import { getApiUrl } from "@/lib/env";
import type { BackupSnapshot, CreateBackupResponse } from "@/features/backups/types";

export function fetchAdminBackups() {
  return apiFetch<BackupSnapshot[]>("/api/v1/admin/backups");
}

export function fetchAdminBackup(snapshotId: string) {
  return apiFetch<BackupSnapshot>(`/api/v1/admin/backups/${snapshotId}`);
}

export function createAdminBackup() {
  return apiFetch<CreateBackupResponse>("/api/v1/admin/backups", {
    method: "POST",
  });
}

export function buildBackupDownloadUrl(snapshotId: string) {
  return getApiUrl(`/api/v1/admin/backups/${snapshotId}/download`);
}
