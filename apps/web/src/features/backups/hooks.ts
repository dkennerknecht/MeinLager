"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAdminBackup, fetchAdminBackups, fetchAdminRestoreRun } from "@/features/backups/api";
import type { BackupSnapshot, RestoreRun } from "@/features/backups/types";

function hasRunningSnapshot(snapshots: BackupSnapshot[] | undefined) {
  return (snapshots ?? []).some((snapshot) => snapshot.status === "RUNNING" || snapshot.status === "PENDING");
}

function isRunningRestore(restoreRun: RestoreRun | undefined) {
  return restoreRun ? restoreRun.status === "RUNNING" || restoreRun.status === "PENDING" : false;
}

export function useAdminBackups(enabled = true) {
  return useQuery({
    queryKey: ["admin-backups"],
    queryFn: fetchAdminBackups,
    enabled,
    retry: false,
    refetchInterval: (query) => (hasRunningSnapshot(query.state.data) ? 2_000 : false),
  });
}

export function useAdminBackup(snapshotId: string, enabled = true) {
  return useQuery({
    queryKey: ["admin-backups", snapshotId],
    queryFn: () => fetchAdminBackup(snapshotId),
    enabled: enabled && Boolean(snapshotId),
    retry: false,
  });
}

export function useAdminRestoreRun(runId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["admin-backups", "restore-run", runId],
    queryFn: () => fetchAdminRestoreRun(runId as string),
    enabled: enabled && Boolean(runId),
    retry: false,
    refetchInterval: (query) => (isRunningRestore(query.state.data) ? 2_000 : false),
  });
}
