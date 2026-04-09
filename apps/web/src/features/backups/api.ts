import { apiFetch } from "@/lib/api";
import { getApiUrl } from "@/lib/env";
import type { BackupSnapshot, CreateBackupResponse, RestoreRun, StartRestoreResponse } from "@/features/backups/types";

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

export function startAdminRestore(snapshotId: string) {
  return apiFetch<StartRestoreResponse>(`/api/v1/admin/backups/${snapshotId}/restore`, {
    method: "POST",
  });
}

export function fetchAdminRestoreRun(runId: string) {
  return apiFetch<RestoreRun>(`/api/v1/admin/backups/restore-runs/${runId}`);
}

export function buildBackupDownloadUrl(snapshotId: string) {
  return getApiUrl(`/api/v1/admin/backups/${snapshotId}/download`);
}
