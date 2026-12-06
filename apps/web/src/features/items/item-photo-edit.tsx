"use client";

import Image from "next/image";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { getApiUrl } from "@/lib/env";
import { choosePhotoDisplay, cropPhotoEdit, getPhotoEdit, queuePhotoEdit } from "./item-photo-edit-api";

function CompareImage({ src, label }: { src: string; label: string }) {
  return (
    <figure className="min-w-0 space-y-2">
      <a aria-label={`${label} in voller Größe öffnen`} className="relative block aspect-[4/3] overflow-hidden rounded-xl border border-border bg-surface" href={src} rel="noreferrer" target="_blank">
        <Image alt={label} className="object-contain" fill sizes="(max-width: 640px) 42vw, 260px" src={src} unoptimized />
      </a>
      <figcaption className="text-sm font-semibold text-ink">{label}</figcaption>
    </figure>
  );
}

export function ItemPhotoEdit({ itemId, imageId, originalUrl, canEdit }: {
  itemId: string;
  imageId: string;
  originalUrl: string;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["item-photo-edit", itemId, imageId];
  const [comparisonToggled, setComparisonToggled] = useState<boolean>();
  const edit = useQuery({
    queryKey,
    queryFn: ({ signal }) => getPhotoEdit(itemId, imageId, signal),
    refetchInterval: (query) => ["queued", "processing"].includes(query.state.data?.status ?? "") ? 3500 : false,
  });
  const queue = useMutation({
    mutationFn: () => queuePhotoEdit(itemId, imageId),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setComparisonToggled(true);
    },
  });
  const refreshDisplay = async (data: NonNullable<typeof edit.data>) => {
    queryClient.setQueryData(queryKey, data);
    await Promise.all(["item", "items", "storage-overview", "storage-location", "shelf", "drawer"].map(
      (key) => queryClient.invalidateQueries({ queryKey: [key] }),
    ));
  };
  const choose = useMutation({
    mutationFn: (preferred: boolean) => choosePhotoDisplay(itemId, imageId, preferred),
    onSuccess: refreshDisplay,
  });
  const crop = useMutation({
    mutationFn: () => cropPhotoEdit(itemId, imageId),
    onSuccess: refreshDisplay,
  });
  const { available, status, edited_url: editedUrl, error, preferred, framed, uncropped_url: uncroppedUrl } = edit.data ?? {};
  const showComparison = comparisonToggled ?? true;
  const busy = queue.isPending || status === "queued" || status === "processing";

  if (!canEdit && !editedUrl) return null;
  if (edit.isPending) return null;
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-3">
      {canEdit && !editedUrl ? (
        <div className="space-y-2">
          <Button className="min-h-11" disabled={busy || !available} onClick={() => queue.mutate()} type="button">
            <Sparkles aria-hidden="true" size={18} />
            {busy ? "KI-Aufbereitung läuft" : status === "failed" ? "KI-Aufbereitung erneut versuchen" : "Mit KI aufbereiten"}
          </Button>
          <p className="text-sm text-ink/75">Nur dieses Foto wird zur Aufbereitung an OpenAI gesendet. Das Original bleibt erhalten.</p>
        </div>
      ) : null}
      {busy ? <p className="text-sm text-ink" role="status">Die Aufbereitung läuft im Hintergrund. Du kannst diese Seite verlassen.</p> : null}
      {!available && !editedUrl && !edit.error ? <p className="text-sm text-ink/75">KI-Aufbereitung ist derzeit nicht verfügbar.</p> : null}
      {queue.error || error || edit.error || choose.error || crop.error ? (
        <p className="text-sm text-danger" role="alert">{choose.error?.message ?? crop.error?.message ?? queue.error?.message ?? error ?? edit.error?.message}</p>
      ) : null}
      {editedUrl ? (
        <>
          <div className="flex flex-wrap gap-2">
            {canEdit ? (
              <>
                <Button className="min-h-11" disabled={choose.isPending || crop.isPending} onClick={() => {
                  crop.reset();
                  choose.mutate(!preferred);
                }} type="button">{preferred ? "Original anzeigen" : "KI-Version übernehmen"}</Button>
                {!framed ? <Button className="min-h-11 border border-border bg-surface text-ink" disabled={choose.isPending || crop.isPending} onClick={() => {
                  choose.reset();
                  crop.mutate();
                }} type="button">{crop.isPending ? "Zuschnitt läuft" : "Enger zuschneiden"}</Button> : null}
              </>
            ) : null}
            <Button aria-expanded={showComparison} className="min-h-11 border border-border bg-surface text-ink" onClick={() => setComparisonToggled(!showComparison)} type="button">
              {showComparison ? "Vergleich ausblenden" : "Original und KI-Version vergleichen"}
            </Button>
          </div>
          {preferred ? <p className="text-sm text-ink/75" role="status">Die KI-Version ist als Anzeigebild ausgewählt.</p> : null}
          {showComparison ? (
            <div className="space-y-3">
              <div aria-label="Original und KI-Version" className="grid grid-cols-2 gap-3" role="group">
                <CompareImage label="Original" src={originalUrl} />
                <CompareImage label="KI-Version" src={getApiUrl(editedUrl)} />
              </div>
              <p className="text-sm text-ink/75">KI kann Details verändern. Für Aufdrucke und technische Merkmale gilt das Original.</p>
              {uncroppedUrl ? <a className="text-sm font-semibold text-accent underline" href={getApiUrl(uncroppedUrl)} rel="noreferrer" target="_blank">KI-Version ohne lokalen Zuschnitt öffnen</a> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
