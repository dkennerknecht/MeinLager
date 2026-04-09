"use client";

import { Card } from "@/components/ui/card";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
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
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">KI-Zählvorschlag</h3>
        <p className="text-sm text-ink/68">Vision-Ergebnis nur als Vorschlag, ohne automatische Bestandsbuchung.</p>
      </div>
      <UploadDropzone label="Bild für KI-Zählvorschlag hochladen" onFile={onFile} />
      {result ? (
        <Card>
          <h3 className="text-lg font-semibold">KI-Vorschlag</h3>
          <p className="mt-2 text-sm text-ink/70">Status: {result.status ?? "-"}</p>
          <p className="text-sm text-ink/70">Erkannte Anzahl: {result.result_count ?? "-"}</p>
          <p className="text-sm text-ink/70">Confidence: {result.confidence ?? "-"}</p>
        </Card>
      ) : null}
      <AnchoredErrorNotice message={error} />
    </div>
  );
}
