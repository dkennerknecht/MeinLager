"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Camera } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionCard } from "@/components/ui/section-card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import type { AiCountRun } from "./types";

export function PhotoCountPanel({ count, apply, className }: {
  count: (file: File) => Promise<AiCountRun>;
  apply: (runId: string, checkedCount: number) => Promise<void>;
  className?: string;
}) {
  const [checked, setChecked] = useState("");
  const [saved, setSaved] = useState(false);
  const suggestion = useMutation({ mutationFn: count });
  const booking = useMutation({
    mutationFn: ({ runId, checkedCount }: { runId: string; checkedCount: number }) => apply(runId, checkedCount),
    onSuccess: () => setSaved(true),
  });
  const run = suggestion.data;
  const estimate = run?.result_count;
  const verified = /^\d+$/.test(checked) && Number(checked) === estimate;

  return (
    <SectionCard className={className} contentClassName="space-y-4" icon={Camera} title="Zählvorschlag per Foto"
      description="OpenAI zählt ganze Artikel im Foto. Prüfe den Vorschlag am Original, bevor du ihn übernimmst.">
      {suggestion.isPending || booking.isPending ? (
        <p role="status">{suggestion.isPending ? "Das Foto wird ausgewertet." : "Die geprüfte Anzahl wird gespeichert."}</p>
      ) : (
        <UploadDropzone accept="image/*,.heic,.heif" footer="Nur das ausgewählte Foto und der Artikelname werden an OpenAI gesendet."
          label="Originalfoto für Zählvorschlag auswählen" onFile={(file) => {
            setChecked("");
            setSaved(false);
            booking.reset();
            suggestion.mutate(file);
          }} />
      )}
      {run && estimate == null ? <p role="status">Keine eindeutige Anzahl erkannt. Bitte selbst zählen und manuell eintragen.</p> : null}
      {run && estimate != null ? (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <p className="font-semibold">Vorschlag: {estimate}</p>
          {saved ? <p className="text-success" role="status">Geprüfte Anzahl übernommen.</p> : run.can_apply ? (
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault();
              if (verified && !booking.isPending && !suggestion.isPending) {
                booking.mutate({ runId: run.id, checkedCount: Number(checked) });
              }
            }}>
              <label className="block space-y-1">
                <span className="block text-sm">Selbst gezählte Anzahl</span>
                <Input disabled={booking.isPending} inputMode="numeric" onChange={(event) => setChecked(event.target.value)} value={checked} />
              </label>
              {checked && !verified ? <p className="text-sm text-ink/75">Deine Anzahl weicht vom Vorschlag ab. Bitte trage sie manuell ein.</p> : null}
              <Button disabled={!verified || booking.isPending || suggestion.isPending} type="submit">Geprüfte Anzahl übernehmen</Button>
            </form>
          ) : <p className="text-sm text-ink/75">Dieser Wert kann nicht übernommen werden. Bitte selbst zählen.</p>}
        </div>
      ) : null}
      {suggestion.error || booking.error ? <p className="text-sm text-danger" role="alert">{suggestion.error?.message ?? booking.error?.message}</p> : null}
    </SectionCard>
  );
}
