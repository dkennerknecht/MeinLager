"use client";

import { Card } from "@/components/ui/card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";

export function ImageCountPanel({
  onFile,
  result,
  error
}: {
  onFile?: (file: File) => void;
  result?: { result_count?: number | null; confidence?: number | null; status?: string } | null;
  error?: string | null;
}) {
  return (
    <div className="space-y-3">
      <UploadDropzone label="Bild fuer AI-Zaehlevorschlag hochladen" onFile={onFile} />
      {result ? (
        <Card>
          <h3 className="text-lg font-semibold">AI-Vorschlag</h3>
          <p className="mt-2 text-sm text-ink/70">Status: {result.status ?? "-"}</p>
          <p className="text-sm text-ink/70">Erkannte Anzahl: {result.result_count ?? "-"}</p>
          <p className="text-sm text-ink/70">Confidence: {result.confidence ?? "-"}</p>
        </Card>
      ) : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
