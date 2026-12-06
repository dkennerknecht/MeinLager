"use client";

import { useMutation } from "@tanstack/react-query";
import { Camera } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import type { AiCountRun } from "./types";

export function PhotoCountPanel({ count, apply, className }: {
  count: (file: File) => Promise<AiCountRun>;
  apply: (runId: string, checkedCount: number) => Promise<void>;
  className?: string;
}) {
  const suggestion = useMutation({ mutationFn: count });
  const booking = useMutation({
    mutationFn: ({ runId, checkedCount }: { runId: string; checkedCount: number }) => apply(runId, checkedCount),
  });
  const run = suggestion.data;
  const estimate = run?.result_count;

  return (
    <SectionCard className={className} contentClassName="space-y-4" icon={Camera} title="Zählvorschlag per Foto"
      description="OpenAI zählt ganze Artikel im Foto. Prüfe den Vorschlag am Original, bevor du ihn übernimmst.">
      {suggestion.isPending || booking.isPending ? (
        <p role="status">{suggestion.isPending ? "Das Foto wird ausgewertet." : "Der Zählvorschlag wird übernommen."}</p>
      ) : (
        <UploadDropzone accept="image/*,.heic,.heif" footer="Nur das ausgewählte Foto und der Artikelname werden an OpenAI gesendet."
          label="Originalfoto für Zählvorschlag auswählen" onFile={(file) => {
            booking.reset();
            suggestion.mutate(file);
          }} />
      )}
      {run && estimate == null ? <p role="status">Keine eindeutige Anzahl erkannt. Bitte selbst zählen und manuell eintragen.</p> : null}
      {run && estimate != null ? (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <p className="font-semibold">Vorschlag: {estimate}</p>
          {booking.isSuccess ? <p className="text-success" role="status">KI-Vorschlag übernommen.</p> : run.can_apply ? (
            <Button disabled={booking.isPending || suggestion.isPending} onClick={() => {
              booking.mutate({ runId: run.id, checkedCount: estimate });
            }} type="button">KI-Vorschlag übernehmen ({estimate})</Button>
          ) : <p className="text-sm text-ink/75">Dieser Wert kann nicht übernommen werden. Bitte selbst zählen.</p>}
        </div>
      ) : null}
      {suggestion.error || booking.error ? <p className="text-sm text-danger" role="alert">{suggestion.error?.message ?? booking.error?.message}</p> : null}
    </SectionCard>
  );
}
