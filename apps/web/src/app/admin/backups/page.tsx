"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, RotateCcw, Save } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useSession } from "@/components/ui/session-provider";
import { buildBackupDownloadUrl, createAdminBackup, startAdminRestore } from "@/features/backups/api";
import { useAdminBackups, useAdminRestoreRun } from "@/features/backups/hooks";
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
  const [restoreSnapshot, setRestoreSnapshot] = useState<BackupSnapshot | null>(null);
  const [restoreConfirmText, setRestoreConfirmText] = useState("");
  const [activeRestoreRunId, setActiveRestoreRunId] = useState<string | null>(null);
  const [lastRestoreStatus, setLastRestoreStatus] = useState<string | null>(null);

  const restoreRunQuery = useAdminRestoreRun(activeRestoreRunId, adminEnabled);
  const restoreRun = restoreRunQuery.data;

  const runningSnapshotCount = snapshots.filter((snapshot) => snapshot.status === "RUNNING" || snapshot.status === "PENDING").length;
  const restoreRunning = restoreRun ? restoreRun.status === "RUNNING" || restoreRun.status === "PENDING" : false;
  const hasRunningJob = runningSnapshotCount > 0 || restoreRunning;

  useEffect(() => {
    if (!restoreRun || restoreRun.status === lastRestoreStatus) {
      return;
    }
    if (restoreRun.status === "SUCCESS") {
      setStatusMessage("Restore erfolgreich abgeschlossen.");
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-backups"] });
    } else if (restoreRun.status === "FAILED") {
      setErrorMessage(restoreRun.error_message || "Restore fehlgeschlagen.");
    }
    setLastRestoreStatus(restoreRun.status);
  }, [lastRestoreStatus, queryClient, restoreRun]);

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

  const restoreMutation = useMutation({
    mutationFn: (snapshotId: string) => startAdminRestore(snapshotId),
    onSuccess: async (response) => {
      setStatusMessage("Restore wurde gestartet. Vorab wurde ein Pre-Restore-Backup erstellt.");
      setErrorMessage(null);
      setRestoreSnapshot(null);
      setRestoreConfirmText("");
      setActiveRestoreRunId(response.restore_run.id);
      setLastRestoreStatus(response.restore_run.status);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restore"
        subtitle="Admin"
        description="Server-Backups erstellen, herunterladen und Full-Restore ausführen."
        meta={[`${snapshots.length} Snapshots`, `${runningSnapshotCount} laufend`]}
        action={
          <Button disabled={createBackupMutation.isPending || hasRunningJob} onClick={() => createBackupMutation.mutate()} type="button">
            <Save className="h-4 w-4" />
            Backup jetzt erstellen
          </Button>
        }
      />
      {statusMessage ? <p className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <AnchoredErrorNotice message={errorMessage} />

      {restoreRun ? (
        <SectionCard title="Restore-Status" description="Laufender oder letzter Restore-Lauf.">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-strong p-4">
            <StatusPill tone={restoreRun.status === "SUCCESS" ? "success" : restoreRun.status === "FAILED" ? "danger" : "accent"}>
              {restoreRun.status}
            </StatusPill>
            <p className="text-sm text-ink/72">Run: {restoreRun.id}</p>
            <p className="text-sm text-ink/72">Start: {formatDate(restoreRun.started_at)}</p>
            <p className="text-sm text-ink/72">Ende: {formatDate(restoreRun.completed_at)}</p>
            {restoreRun.pre_restore_snapshot_id ? <p className="text-sm text-ink/72">Pre-Restore: {restoreRun.pre_restore_snapshot_id}</p> : null}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="Server-Backups" description="Neueste Snapshots zuerst. Restore führt immer einen Full-Restore aus (DB + Uploads).">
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
                  <Button
                    className="border border-border bg-surface px-3 py-2 text-ink hover:bg-surface"
                    disabled={snapshot.status !== "SUCCESS" || hasRunningJob}
                    onClick={() => {
                      setRestoreSnapshot(snapshot);
                      setRestoreConfirmText("");
                    }}
                    type="button"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restore
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {!snapshots.length ? <p className="text-sm text-ink/58">Noch keine Backups vorhanden.</p> : null}
        </div>
      </SectionCard>

      {restoreSnapshot ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-xl border border-border bg-surface p-5 shadow-panel">
            <h3 className="text-lg font-semibold text-ink">Restore bestätigen</h3>
            <p className="mt-3 text-sm leading-6 text-ink/72">
              Der Restore ersetzt den aktuellen Stand vollständig (DB + Uploads). Vorher wird automatisch ein Pre-Restore-Backup erzeugt.
            </p>
            <p className="mt-2 text-xs text-ink/56 break-all">Snapshot: {restoreSnapshot.id}</p>
            <label className="mt-4 block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Zur Bestätigung RESTORE eingeben</span>
              <input
                className="w-full rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface"
                onChange={(event) => setRestoreConfirmText(event.target.value)}
                placeholder="RESTORE"
                value={restoreConfirmText}
              />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                disabled={restoreConfirmText !== "RESTORE" || restoreMutation.isPending}
                onClick={() => restoreMutation.mutate(restoreSnapshot.id)}
                type="button"
              >
                Restore starten
              </Button>
              <Button
                className="border border-border bg-surface px-4 py-2.5 text-ink hover:bg-surface"
                onClick={() => {
                  setRestoreSnapshot(null);
                  setRestoreConfirmText("");
                }}
                type="button"
              >
                Abbrechen
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
