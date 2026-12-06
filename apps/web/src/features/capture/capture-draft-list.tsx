"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { getApiUrl } from "@/lib/env";
import { captureHref, capturePageSize, discardCaptureDraft, fetchCaptureDrafts, publishCaptureDraft, type CaptureDraft } from "./api";
import { useCaptureOwner } from "./capture-access";

const suggestionLabels: Record<CaptureDraft["suggestion_status"], string> = {
  disabled: "Titel ergänzen",
  queued: "KI-Vorschlag ausstehend",
  processing: "KI analysiert das Foto",
  suggested: "KI-Vorschlag, bitte prüfen",
  unknown: "Nicht eindeutig erkannt. Bitte Titel ergänzen.",
  failed: "KI-Vorschlag nicht verfügbar. Bitte Titel ergänzen.",
};

function DraftCard({ draft, onPublished }: { draft: CaptureDraft; onPublished: (itemId: string) => void }) {
  const queryClient = useQueryClient();
  const owner = useCaptureOwner();
  const [input, setInput] = useState<string>();
  const [descriptionInput, setDescriptionInput] = useState<string>();
  const title = input ?? draft.suggested_title ?? "";
  const description = descriptionInput ?? draft.suggested_description ?? "";
  const publish = useMutation({
    mutationFn: () => publishCaptureDraft(draft.id, title.trim(), description.trim() || undefined),
    onSuccess: ({ item_id }) => {
      onPublished(item_id);
      void queryClient.invalidateQueries({ queryKey: ["items"] });
      void queryClient.invalidateQueries({ queryKey: ["drawer"] });
      void queryClient.invalidateQueries({ queryKey: ["shelf"] });
      void queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] });
    },
  });
  const discard = useMutation({
    mutationFn: () => discardCaptureDraft(draft.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] }),
  });
  const busy = publish.isPending || discard.isPending || publish.isSuccess || discard.isSuccess;
  const error = publish.error ?? discard.error;

  return (
    <form className="grid gap-3 rounded-xl border border-border bg-surface-strong p-3 sm:grid-cols-[112px_1fr]" onSubmit={(event) => {
      event.preventDefault();
      if (title.trim() && !busy) publish.mutate();
    }}>
      {draft.photo_url ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface sm:aspect-square">
          <Image alt="Aufnahme des Artikels" className="object-contain" fill loading="lazy" sizes="(max-width: 640px) 100vw, 112px" src={getApiUrl(draft.photo_url)} unoptimized />
        </div>
      ) : null}
      <div className="min-w-0 space-y-2">
        <Link className="break-words text-sm font-semibold text-accent" href={captureHref(draft.target.kind, draft.target.id)}>{draft.target.label}</Link>
        <label className="block space-y-1">
          <span className="text-sm">{draft.suggestion_status === "suggested" && !draft.suggested_title
            ? "Titel ergänzen"
            : suggestionLabels[draft.suggestion_status]}</span>
          <Input aria-label="Artikeltitel" disabled={busy} maxLength={255} onChange={(event) => setInput(event.target.value)} placeholder="Titel eingeben" required value={title} />
        </label>
        {draft.detail_photo_urls?.length ? (
          <div className="flex flex-wrap gap-2">
            {draft.detail_photo_urls.map((url, index) => (
              <a aria-label={`Detailfoto ${index + 1} groß öffnen`} className="relative block size-16 overflow-hidden rounded-lg border border-border" href={getApiUrl(url)} key={url} rel="noreferrer" target="_blank">
                <Image alt={`Detailfoto ${index + 1}`} className="object-contain" fill sizes="64px" src={getApiUrl(url)} unoptimized />
              </a>
            ))}
          </div>
        ) : null}
        <label className="block space-y-1">
          <span className="text-sm">Artikelinformationen {draft.suggested_description ? "(KI-Vorschlag, bitte prüfen)" : "(optional)"}</span>
          <textarea aria-label="Artikelinformationen" className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
            disabled={busy} maxLength={2000} onChange={(event) => setDescriptionInput(event.target.value)} rows={3}
            placeholder="Zum Beispiel Eingangs- und Ausgangsspannung" value={description} />
        </label>
        {error ? <p className="text-sm text-danger" role="alert">{error.message}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" disabled={busy || !title.trim()} type="submit">Artikel anlegen</Button>
          <button className="min-h-11 rounded-xl px-3 text-sm font-medium text-danger" disabled={busy} onClick={() => {
            if (window.confirm("Entwurf und alle Fotos wirklich löschen?")) discard.mutate();
          }} type="button">Verwerfen</button>
        </div>
      </div>
    </form>
  );
}

export function CaptureDraftList() {
  const owner = useCaptureOwner();
  const [offset, setOffset] = useState(0);
  const [lastPublished, setLastPublished] = useState<string>();
  const { data, isPending, error } = useQuery({
    queryKey: ["capture", owner, "drafts", offset],
    queryFn: () => fetchCaptureDrafts(offset),
    refetchInterval: (query) => query.state.data?.drafts.some((draft) => ["queued", "processing"].includes(draft.suggestion_status)) ? 2500 : false,
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Meine Entwürfe" description="Titel prüfen oder nachtragen. Erst beim Anlegen wird daraus ein Artikel am erfassten Lagerplatz. Der Bestand bleibt unverändert." />
      {lastPublished ? <p className="text-sm text-success" role="status">Artikel angelegt. <Link className="font-semibold underline" href={`/items/${lastPublished}`}>Zum Artikel</Link></p> : null}
      <SectionCard icon={Archive} title="Schnellerfassung">
        <div className="space-y-3">
          {isPending ? <p role="status">Entwürfe werden geladen.</p> : null}
          {error ? <p className="text-sm text-danger" role="alert">{error.message}</p> : null}
          {data?.drafts.length === 0 ? <p>Hier sind keine Entwürfe. Scanne einen Lager-QR-Code, um Artikel zu erfassen.</p> : null}
          {data?.drafts.map((draft) => <DraftCard draft={draft} key={draft.id} onPublished={setLastPublished} />)}
          {offset > 0 || data?.has_more ? (
            <div className="flex gap-2">
              <Button disabled={offset === 0 || isPending} onClick={() => setOffset(Math.max(0, offset - capturePageSize))} type="button">Neuere Entwürfe</Button>
              <Button disabled={!data?.has_more || isPending} onClick={() => setOffset(offset + capturePageSize)} type="button">Ältere Entwürfe</Button>
            </div>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}
