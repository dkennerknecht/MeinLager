"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, FileSpreadsheet, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { applyImportRun, uploadImportRun, validateImport } from "@/features/import-export/api";
import { CsvValidationResult } from "@/features/import-export/types";

export default function ImportPage() {
  const [result, setResult] = useState<CsvValidationResult | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const applyMutation = useMutation({
    mutationFn: (id: string) => applyImportRun(id),
    onSuccess: () => {
      setStatusMessage("Import erfolgreich angewendet.");
      setErrorMessage(null);
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="CSV Import"
        subtitle="Upload, Validate, Apply"
        description="Upload, Validierung, Fehlerliste und späteres Apply auf denselben Run."
        meta={result ? [`${result.summary.rows ?? 0} Rows`, `${result.issues.length} Issues`] : undefined}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={Upload} label="Upload" tone="accent" value={runId ? "Erfasst" : "Offen"} />
        <StatCard icon={FileSpreadsheet} label="Validation" tone={result?.is_valid ? "success" : result ? "warning" : "default"} value={result ? (result.is_valid ? "Valid" : "Fehler") : "Wartet"} />
        <StatCard icon={AlertTriangle} label="Issues" value={result?.issues.length ?? 0} />
      </div>
      <SectionCard description="CSV hochladen, lokal validieren und denselben Run für Apply verwenden." icon={Upload} title="Import-Quelle">
        <UploadDropzone
          label="CSV fuer Item-Import auswaehlen"
          onFile={async (file) => {
            try {
              const validation = await validateImport(file);
              const run = await uploadImportRun(file);
              setResult(validation);
              setRunId(run.id);
              setStatusMessage(validation.is_valid ? "CSV validiert und Run gespeichert." : "CSV hat Validierungsfehler.");
              setErrorMessage(null);
            } catch (error) {
              setErrorMessage(error instanceof Error ? error.message : "Import fehlgeschlagen.");
            }
          }}
        />
      </SectionCard>
      {statusMessage ? <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{statusMessage}</p> : null}
      {errorMessage ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorMessage}</p> : null}
      {result ? (
        <SectionCard description="Nur valide Runs können angewendet werden. Fehler bleiben sichtbar und werden nicht versteckt." icon={FileSpreadsheet} title="Validation Summary">
          <div className="space-y-3">
            <DataRow description={`Rows: ${String(result.summary.rows ?? "-")}`} meta={`${result.issues.length} Issues`} title={result.is_valid ? "CSV ist valide" : "CSV hat Validierungsfehler"} />
            {result.issues.map((issue, index) => (
              <DataRow
                description={issue.message}
                key={`${issue.row}-${issue.field}-${index}`}
                meta={`Feld ${issue.field}`}
                title={`Zeile ${issue.row}`}
              />
            ))}
          </div>
          <Button className="mt-2" disabled={!result.is_valid || !runId || applyMutation.isPending} onClick={() => runId && applyMutation.mutate(runId)} type="button">
            {applyMutation.isPending ? "Import laeuft..." : "Apply Import"}
          </Button>
        </SectionCard>
      ) : null}
    </div>
  );
}
