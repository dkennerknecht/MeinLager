"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Play, Upload } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { startAdminAiTrainingRun, uploadAdminAiTrainingSamples } from "@/features/ai-training/api";
import { useAdminAiTrainingRun, useAdminAiTrainingRuns, useAdminAiTrainingSamples } from "@/features/ai-training/hooks";
import type { AiTrainingRun } from "@/features/ai-training/types";

function formatDate(value?: string | null) {
  if (!value) {
    return "-";
  }
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function statusTone(status: AiTrainingRun["status"]) {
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

function toNumber(value: unknown, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return fallback;
}

export default function AdminAiTrainingPage() {
  const queryClient = useQueryClient();
  const { data: samples = [] } = useAdminAiTrainingSamples(true);
  const { data: runs = [] } = useAdminAiTrainingRuns(true);
  const [countValue, setCountValue] = useState("22");
  const [gateValue, setGateValue] = useState("0.95");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const activeRunId = selectedRunId ?? runs[0]?.id ?? null;
  const { data: activeRun } = useAdminAiTrainingRun(activeRunId, Boolean(activeRunId));

  const running = runs.some((run) => run.status === "RUNNING" || run.status === "PENDING");
  const sampleCounts = useMemo(() => {
    const grouped = new Map<number, number>();
    for (const sample of samples) {
      grouped.set(sample.count, (grouped.get(sample.count) || 0) + 1);
    }
    return [...grouped.entries()].sort((a, b) => a[0] - b[0]);
  }, [samples]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-ai-training", "samples"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-ai-training", "runs"] });
    if (activeRunId) {
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-training", "run", activeRunId] });
    }
  };

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const count = Number(countValue);
      if (!Number.isFinite(count) || count < 0) {
        throw new Error("Count muss eine Zahl >= 0 sein.");
      }
      return uploadAdminAiTrainingSamples(count, files);
    },
    onSuccess: async (response) => {
      setStatusMessage(`${response.samples.length} Bild(er) mit Count ${countValue} gespeichert.`);
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message),
  });

  const trainMutation = useMutation({
    mutationFn: async () => {
      const gate = Number(gateValue);
      if (!Number.isFinite(gate) || gate < 0 || gate > 1) {
        throw new Error("Gate muss zwischen 0 und 1 liegen.");
      }
      return startAdminAiTrainingRun({ gate_exact_min: gate });
    },
    onSuccess: async (response) => {
      setStatusMessage("Training wurde gestartet.");
      setErrorMessage(null);
      setSelectedRunId(response.run.id);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message),
  });

  const onFilesSelected = (files: FileList | null) => {
    if (!files || !files.length) {
      return;
    }
    uploadMutation.mutate(Array.from(files));
  };

  const activeSummary = (activeRun?.summary_json ?? {}) as Record<string, unknown>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Count-ML Training"
        subtitle="Admin"
        description="Counts erfassen, Bilder aufnehmen/hochladen und Training mit Gate direkt aus der App starten."
        meta={[`${samples.length} Samples`, `${runs.length} Runs`]}
        action={
          <Button disabled={trainMutation.isPending || running || !samples.length} onClick={() => trainMutation.mutate()} type="button">
            <Play className="h-4 w-4" />
            Training starten
          </Button>
        }
      />

      {statusMessage ? <p className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <AnchoredErrorNotice message={errorMessage} />

      <SectionCard title="Samples erfassen" description="Count setzen und Bilder per Kamera oder Upload hinzufügen.">
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <label className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/52">Count</span>
            <input
              className="w-full rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink outline-hidden"
              min={0}
              onChange={(event) => setCountValue(event.target.value)}
              type="number"
              value={countValue}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink hover:border-accent/35">
              <Camera className="h-4 w-4" />
              Kamera
              <input accept="image/*" capture="environment" className="hidden" onChange={(event) => onFilesSelected(event.target.files)} type="file" />
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink hover:border-accent/35">
              <Upload className="h-4 w-4" />
              Bilder hochladen
              <input accept="image/*" className="hidden" multiple onChange={(event) => onFilesSelected(event.target.files)} type="file" />
            </label>
          </div>
        </div>
        <p className="mt-3 text-sm text-ink/64">
          Bilder werden direkt als Training-Samples gespeichert. Train/Test-Aufteilung erfolgt automatisch beim Start eines Runs.
        </p>
      </SectionCard>

      <SectionCard title="Datensatz-Übersicht" description="Aktuelle Verteilung der gespeicherten Counts.">
        {sampleCounts.length ? (
          <div className="flex flex-wrap gap-2">
            {sampleCounts.map(([count, total]) => (
              <StatusPill key={count} tone="neutral">
                {count}: {total}
              </StatusPill>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink/62">Noch keine Samples vorhanden.</p>
        )}
      </SectionCard>

      <SectionCard title="Training steuern" description="Gate definiert die Mindestqualität (Exact Match auf Testsplit).">
        <div className="grid gap-4 sm:grid-cols-[260px_auto] sm:items-end">
          <label className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/52">Gate exact_match_rate_test</span>
            <input
              className="w-full rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink outline-hidden"
              max={1}
              min={0}
              onChange={(event) => setGateValue(event.target.value)}
              step={0.01}
              type="number"
              value={gateValue}
            />
          </label>
          <Button disabled={trainMutation.isPending || running || !samples.length} onClick={() => trainMutation.mutate()} type="button">
            <Play className="h-4 w-4" />
            Training starten
          </Button>
        </div>
        <p className="mt-3 text-sm text-ink/64">
          Während ein Run läuft, wird der Status automatisch aktualisiert. Bei bestandenem Gate wird das aktive Modell automatisch ersetzt.
        </p>
      </SectionCard>

      {activeRun ? (
        <SectionCard title="Aktiver/letzter Run" description="Status, Metriken und Promotion-Entscheidung.">
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={statusTone(activeRun.status)}>{activeRun.status}</StatusPill>
              <StatusPill tone={activeRun.gate_passed ? "success" : "warning"}>
                Gate: {String(activeRun.gate_passed ?? "-")}
              </StatusPill>
              <StatusPill tone={activeRun.promoted ? "success" : "neutral"}>Promoted: {String(activeRun.promoted)}</StatusPill>
            </div>
            <p className="text-sm text-ink/68">Run-ID: {activeRun.id}</p>
            <p className="text-sm text-ink/68">Start: {formatDate(activeRun.started_at)}</p>
            <p className="text-sm text-ink/68">Ende: {formatDate(activeRun.completed_at)}</p>
            <p className="text-sm text-ink/68">Stage: {String(activeSummary.stage ?? "-")}</p>
            <p className="text-sm text-ink/68">
              Best: image_size={toNumber((activeSummary.best as Record<string, unknown> | undefined)?.image_size, -1)} / k=
              {toNumber((activeSummary.best as Record<string, unknown> | undefined)?.k, -1)}
            </p>
            <p className="text-sm text-ink/68">
              Test exact: {toNumber((activeSummary.metrics as Record<string, unknown> | undefined)?.test && ((activeSummary.metrics as Record<string, unknown>).test as Record<string, unknown>).exact_match_rate, -1)}
            </p>
            {activeRun.error_message ? <p className="text-sm text-danger">{activeRun.error_message}</p> : null}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="Run-History" description="Alle bisherigen Trainingsläufe in zeitlicher Reihenfolge.">
        <div className="space-y-3">
          {runs.map((run) => (
            <button
              className="w-full rounded-xl border border-border bg-surface-strong p-4 text-left hover:border-accent/35"
              key={run.id}
              onClick={() => setSelectedRunId(run.id)}
              type="button"
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={statusTone(run.status)}>{run.status}</StatusPill>
                <StatusPill tone={run.gate_passed ? "success" : "warning"}>Gate: {String(run.gate_passed ?? "-")}</StatusPill>
                <StatusPill tone={run.promoted ? "success" : "neutral"}>Promoted: {String(run.promoted)}</StatusPill>
              </div>
              <p className="mt-2 text-xs text-ink/52">{run.id}</p>
              <p className="mt-1 text-sm text-ink/68">Start: {formatDate(run.started_at)} · Ende: {formatDate(run.completed_at)}</p>
            </button>
          ))}
          {!runs.length ? <p className="text-sm text-ink/62">Noch keine Trainingsläufe vorhanden.</p> : null}
        </div>
      </SectionCard>
    </div>
  );
}
