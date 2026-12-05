"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Save } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useSession } from "@/components/ui/session-provider";
import { buildBackupDownloadUrl, createAdminBackup } from "@/features/backups/api";
import { useAdminBackups } from "@/features/backups/hooks";
import type { BackupSnapshot, BackupSnapshotKind, BackupSnapshotStatus } from "@/features/backups/types";
import { isAdmin } from "@/lib/roles";

function formatDate(value: string | null | undefined) {
  if (!value) {
    return "-";
  }
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatBytes(value: number | null | undefined) {
  if (!value || value <= 0) {
    return "-";
  }
  const units = ["B", "KB", "MB", "GB", "TB"];
  let index = 0;
  let size = value;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function kindLabel(kind: BackupSnapshotKind) {
  if (kind === "MANUAL") {
    return "Manuell";
  }
  if (kind === "SCHEDULED") {
    return "Geplant";
  }
  return "Pre-Restore";
}

function statusLabel(status: BackupSnapshotStatus) {
  if (status === "PENDING") {
    return "Ausstehend";
  }
  if (status === "RUNNING") {
    return "Läuft";
  }
  if (status === "SUCCESS") {
    return "Erfolgreich";
  }
  return "Fehlgeschlagen";
}

function statusTone(status: BackupSnapshotStatus) {
  if (status === "SUCCESS") {
    return "success" as const;
  }
  if (status === "FAILED") {
    return "danger" as const;
  }
  if (status === "RUNNING") {
    return "accent" as const;
  }
  return "warning" as const;
}

function startDownload(snapshotId: string) {
  const link = document.createElement("a");
  link.href = buildBackupDownloadUrl(snapshotId);
  link.rel = "noopener";
  link.download = "";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function AdminBackupsPage() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const adminEnabled = isAdmin(session);
  const { data } = useAdminBackups(adminEnabled);
  const snapshots = useMemo(() => data ?? [], [data]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const runningSnapshotCount = snapshots.filter((snapshot) => snapshot.status === "RUNNING" || snapshot.status === "PENDING").length;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-backups"] });
  };

  const createBackupMutation = useMutation({
    mutationFn: createAdminBackup,
    onSuccess: async () => {
      setStatusMessage("Backup wurde gestartet.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restore"
        subtitle="Admin"
        description="Server-Backups erstellen und herunterladen."
        meta={[`${snapshots.length} Snapshots`, `${runningSnapshotCount} laufend`]}
        action={
          <Button disabled={createBackupMutation.isPending || runningSnapshotCount > 0} onClick={() => createBackupMutation.mutate()} type="button">
            <Save className="h-4 w-4" />
            Backup jetzt erstellen
          </Button>
        }
      />
      {statusMessage ? <p className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <AnchoredErrorNotice message={errorMessage} />

      <SectionCard title="Offline-Restore" description="Die Wiederherstellung von Datenbank und Uploads ist nur bei gestoppter Anwendung auf dem Docker-Host möglich.">
        <p className="text-sm text-ink/72">Anleitung: <code>docs/backup-restore.md</code></p>
      </SectionCard>

      <SectionCard title="Server-Backups" description="Neueste Snapshots zuerst.">
        <div className="space-y-3">
          {snapshots.map((snapshot) => (
            <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4" key={snapshot.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={statusTone(snapshot.status)}>{statusLabel(snapshot.status)}</StatusPill>
                    <StatusPill tone="neutral">{kindLabel(snapshot.kind)}</StatusPill>
                    {snapshot.source_snapshot_id ? <StatusPill tone="warning">Quelle: {snapshot.source_snapshot_id}</StatusPill> : null}
                  </div>
                  <p className="text-sm text-ink/78">Erstellt: {formatDate(snapshot.created_at)}</p>
                  <p className="text-sm text-ink/62">Abgeschlossen: {formatDate(snapshot.completed_at)}</p>
                  <p className="text-sm text-ink/62">Größe: {formatBytes(snapshot.file_size_bytes)}</p>
                  <p className="text-xs text-ink/52 break-all">ID: {snapshot.id}</p>
                  <p className="text-xs text-ink/52 break-all">SHA256: {snapshot.sha256 || "-"}</p>
                  {snapshot.error_message ? <p className="text-sm text-danger">{snapshot.error_message}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="border border-border bg-surface px-3 py-2 text-ink hover:bg-surface"
                    disabled={snapshot.status !== "SUCCESS" || !snapshot.file_path}
                    onClick={() => startDownload(snapshot.id)}
                    type="button"
                  >
                    <Download className="h-4 w-4" />
                    Download
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {!snapshots.length ? <p className="text-sm text-ink/58">Noch keine Backups vorhanden.</p> : null}
        </div>
      </SectionCard>
    </div>
  );
}
