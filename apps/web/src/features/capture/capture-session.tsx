"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Camera, ImagePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { fetchCaptureDrafts, fetchCaptureTarget, saveCaptureDetail, saveCaptureDraft, type CaptureDraft, type CaptureTarget } from "./api";
import { useCaptureOwner } from "./capture-access";

const imageTypes = "image/*,.heic,.heif";
const cameraLabel = "Artikelfoto aufnehmen";

export function CaptureSession({ kind, id }: { kind: CaptureTarget["kind"]; id: string }) {
  const queryClient = useQueryClient();
  const owner = useCaptureOwner();
  const target = useQuery({ queryKey: ["capture", owner, "target", kind, id], queryFn: () => fetchCaptureTarget(kind, id) });
  const captureSettings = useQuery({ queryKey: ["capture", owner, "drafts", 0], queryFn: () => fetchCaptureDrafts() });
  const [useAi, setUseAi] = useState(true);
  const [saved, setSaved] = useState(0);
  const [active, setActive] = useState<CaptureDraft>();
  const aiAvailable = captureSettings.data?.ai_available === true;
  const save = useMutation({
    mutationFn: saveCaptureDraft,
    onSuccess: (draft) => {
      setActive(draft);
      setSaved((count) => count + 1);
      void queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] });
    },
  });
  const detail = useMutation({
    mutationFn: saveCaptureDetail,
    onSuccess: (draft) => {
      setActive(draft);
      void queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] });
    },
  });
  const busy = save.isPending || detail.isPending;
  const details = active?.detail_photo_urls?.length ?? 0;
  const detailLimit = active?.detail_photo_limit ?? 0;

  function capture(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file && target.data && !busy) {
      detail.reset();
      save.mutate({ id: crypto.randomUUID(), file, target: target.data, analyze: useAi && aiAvailable });
    }
  }

  function captureDetail(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file && active && !busy && details < detailLimit) {
      save.reset();
      detail.mutate({ draftId: active.id, photoId: crypto.randomUUID(), file });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Schnellerfassung"
        subtitle={target.data?.label}
        description="Erst den Artikel fotografieren, dann optional Typenschild, Etikett oder Aufdruck. Der Lagerplatz bleibt ausgewählt."
      />
      {target.isPending ? <p role="status">Lagerplatz wird geladen.</p> : null}
      {target.isError ? <p className="text-danger" role="alert">{target.error.message}</p> : null}
      {target.data ? (
        <SectionCard icon={Camera} title="Artikel fotografieren">
          <div className="space-y-4">
            <label className="ui-button relative flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-xl px-5 py-5 text-lg font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent has-[:disabled]:cursor-wait has-[:disabled]:opacity-60">
              <Camera aria-hidden="true" size={26} />
              {saved ? "Nächsten Artikel fotografieren" : cameraLabel}
              <input aria-label={saved ? "Nächsten Artikel fotografieren" : cameraLabel} accept={imageTypes} capture="environment" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" disabled={busy} onChange={(event) => capture(event.currentTarget)} type="file" />
            </label>
            <label className="relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
              <ImagePlus aria-hidden="true" size={18} />
              Artikelfoto aus Mediathek
              <input aria-label="Artikelfoto aus Mediathek" accept={imageTypes} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" disabled={busy} onChange={(event) => capture(event.currentTarget)} type="file" />
            </label>
            {active && detailLimit > 0 ? (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <p className="text-sm font-semibold">Zum aktuellen Artikel · {details} von {detailLimit} Detailfotos</p>
                <label className="relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 font-semibold focus-within:outline-2 focus-within:outline-accent has-[:disabled]:opacity-60">
                  <Camera aria-hidden="true" size={18} /> Detailfoto hinzufügen
                  <input aria-label="Detailfoto hinzufügen" accept={imageTypes} capture="environment" className="absolute inset-0 h-full w-full opacity-0" disabled={busy || details >= detailLimit} onChange={(event) => captureDetail(event.currentTarget)} type="file" />
                </label>
                <label className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm focus-within:outline-2 focus-within:outline-accent has-[:disabled]:opacity-60">
                  Detailfoto aus Mediathek
                  <input aria-label="Detailfoto aus Mediathek" accept={imageTypes} className="absolute inset-0 h-full w-full opacity-0" disabled={busy || details >= detailLimit} onChange={(event) => captureDetail(event.currentTarget)} type="file" />
                </label>
              </div>
            ) : null}
            {aiAvailable ? (
              <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <input checked={useAi} className="mt-1 accent-accent" onChange={(event) => setUseAi(event.target.checked)} type="checkbox" />
                <span>Titel und Angaben per KI vorschlagen <span className="block text-ink/70">Gilt für den nächsten Artikel inklusive seiner Detailfotos. Die Fotos werden dafür an OpenAI gesendet.</span></span>
              </label>
            ) : captureSettings.isPending ? null : <p className="text-sm text-ink/70">KI-Titel sind derzeit nicht verfügbar. Du kannst alle Entwürfe später benennen.</p>}
            <p aria-live="polite" className="text-sm font-medium">
              {busy ? "Foto wird gespeichert. Bitte diese Seite offen lassen." : saved ? `${saved} ${saved === 1 ? "Entwurf gespeichert" : "Entwürfe gespeichert"}.` : "Fotos erscheinen zuerst in deinen Entwürfen."}
            </p>
            {save.isError ? (
              <div className="space-y-2" role="alert">
                <p className="text-sm text-danger">Speichern fehlgeschlagen: {save.error.message}</p>
                <Button onClick={() => save.variables && save.mutate(save.variables)} type="button">Foto erneut speichern</Button>
              </div>
            ) : null}
            {detail.isError ? (
              <div className="space-y-2" role="alert">
                <p className="text-sm text-danger">Detailfoto nicht gespeichert: {detail.error.message}</p>
                <Button onClick={() => detail.variables && detail.mutate(detail.variables)} type="button">Detailfoto erneut speichern</Button>
              </div>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Link className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium" href="/capture/drafts">
          <Archive aria-hidden="true" size={18} /> Meine Entwürfe
        </Link>
        <Link className="inline-flex min-h-12 items-center rounded-xl px-3 py-2 text-sm font-medium text-accent" href={`/storage/${kind === "drawer" ? "drawers" : "shelves"}/${encodeURIComponent(id)}`}>
          Zum Lagerplatz
        </Link>
      </div>
    </div>
  );
}
