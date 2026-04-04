"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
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
      <PageHeader title="CSV Import" description="Upload, Validate, Fehlerliste und spaeteres Apply auf denselben Run." />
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
      {statusMessage ? <p className="text-sm text-emerald-700">{statusMessage}</p> : null}
      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      {result ? (
        <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
          <h2 className="text-lg font-semibold">Validation Summary</h2>
          <p className="mt-2 text-sm text-ink/70">Rows: {String(result.summary.rows ?? "-")}</p>
          <p className="text-sm text-ink/70">Issues: {result.issues.length}</p>
          <ul className="mt-4 space-y-2 text-sm">
            {result.issues.map((issue, index) => (
              <li key={`${issue.row}-${issue.field}-${index}`}>
                Zeile {issue.row}: {issue.field} - {issue.message}
              </li>
            ))}
          </ul>
          <Button className="mt-4" disabled={!result.is_valid || !runId || applyMutation.isPending} onClick={() => runId && applyMutation.mutate(runId)} type="button">
            {applyMutation.isPending ? "Import laeuft..." : "Apply Import"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
