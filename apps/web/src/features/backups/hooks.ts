"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAdminBackup, fetchAdminBackups } from "@/features/backups/api";
import type { BackupSnapshot } from "@/features/backups/types";

function hasRunningSnapshot(snapshots: BackupSnapshot[] | undefined) {
  return (snapshots ?? []).some((snapshot) => snapshot.status === "RUNNING" || snapshot.status === "PENDING");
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
