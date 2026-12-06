"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { countCapturePhoto, publishCaptureDraft, saveCaptureEntry, type CaptureDraft, type CaptureEntry, type CaptureTarget } from "./api";
import { useCaptureOwner } from "./capture-access";

type Fields = { title: string; article_number: string; manufacturer: string; description: string; bin_id: string; quantity: string };

export function CaptureEntryForm({ draft, bins, initialBinId, disabled = false, onPublished, onDeferred }: {
  draft: CaptureDraft;
  bins: NonNullable<CaptureTarget["bins"]>;
  initialBinId?: string;
  disabled?: boolean;
  onPublished: (itemId: string) => void;
  onDeferred?: () => void;
}) {
  const queryClient = useQueryClient();
  const owner = useCaptureOwner();
  const [values, setValues] = useState<Partial<Fields>>({});
  const [message, setMessage] = useState<string>();
  const [countUsed, setCountUsed] = useState(false);
  function set(key: keyof Fields, value: string) { setValues((current) => ({ ...current, [key]: value })); }
  const title = values.title ?? draft.entry?.title ?? draft.suggested_title ?? "";
  const description = values.description ?? draft.entry?.description ?? draft.suggested_description ?? "";
  const articleNumber = values.article_number ?? draft.entry?.article_number ?? "";
  const manufacturer = values.manufacturer ?? draft.entry?.manufacturer ?? "";
  const binId = values.bin_id ?? (draft.entry ? draft.entry.bin_id : initialBinId) ?? "";
  const quantity = values.quantity ?? (draft.entry?.quantity == null ? "" : String(draft.entry.quantity));
  const validQuantity = quantity === "" || (/^\d+$/.test(quantity) && Number(quantity) <= 99999999999);
  const entry: CaptureEntry = {
    title: title.trim(), description: description.trim(), article_number: articleNumber.trim(), manufacturer: manufacturer.trim() || null,
    bin_id: binId || null, quantity: quantity === "" ? null : Number(quantity),
  };
  const save = useMutation({
    mutationFn: () => saveCaptureEntry(draft.id, {
      ...entry,
      title: title.trim() || null,
      description: values.description === undefined && draft.entry?.description == null && !description.trim() ? null : entry.description,
    }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["capture", owner, "draft", draft.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] });
      setMessage("Entwurf mit Eingaben gespeichert.");
      onDeferred?.();
    },
  });
  const publish = useMutation({
    mutationFn: () => publishCaptureDraft(draft.id, { ...entry, title: title.trim() }),
    onSuccess: ({ item_id }) => {
      for (const key of ["items", "drawer", "shelf", "storage-location", "storage-overview"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      void queryClient.invalidateQueries({ queryKey: ["capture", owner, "drafts"] });
      onPublished(item_id);
    },
  });
  const count = useMutation({ mutationFn: (file: File) => countCapturePhoto(draft.id, file, title.trim()) });
  const suggestedQuantity = count.data?.quantity;
  const busy = disabled || publish.isPending || publish.isSuccess || save.isPending || count.isPending;
  const error = publish.error ?? save.error ?? count.error;

  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (!busy && title.trim() && validQuantity) publish.mutate();
    }}>
      {["queued", "processing"].includes(draft.suggestion_status) ? <p className="text-sm text-ink/70" role="status">KI-Vorschläge werden vorbereitet. Du kannst schon weiterarbeiten.</p> : null}
      <label className="block space-y-1">
        <span className="text-sm">Artikeltitel {draft.suggested_title && values.title === undefined && !draft.entry?.title ? "(KI-Vorschlag)" : ""}</span>
        <Input aria-label="Artikeltitel" disabled={busy} maxLength={255} onChange={(event) => set("title", event.target.value)} required value={title} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1"><span className="text-sm">Artikelnummer</span>
          <Input disabled={busy} maxLength={120} onChange={(event) => set("article_number", event.target.value)} value={articleNumber} />
        </label>
        <label className="block space-y-1"><span className="text-sm">Hersteller</span>
          <Input disabled={busy} maxLength={255} onChange={(event) => set("manufacturer", event.target.value)} value={manufacturer} />
        </label>
        <label className="block space-y-1"><span className="text-sm">Fach</span>
          <select className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm" disabled={busy} onChange={(event) => set("bin_id", event.target.value)} value={binId}>
            <option value="">Ohne Fach</option>
            {binId && !bins.some((bin) => bin.id === binId) ? <option value={binId}>Gespeichertes Fach</option> : null}
            {bins.map((bin) => <option key={bin.id} value={bin.id}>{bin.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1"><span className="text-sm">Stückzahl</span>
          <Input disabled={busy} inputMode="numeric" onChange={(event) => set("quantity", event.target.value)} placeholder="Optional" value={quantity} />
        </label>
      </div>
      {!validQuantity ? <p className="text-sm text-danger">Bitte eine ganze Stückzahl ab 0 eingeben.</p> : null}
      <div className="rounded-xl border border-border p-3 text-sm">
        <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-accent focus-within:outline-2">
          <Camera aria-hidden="true" size={18} /> Foto für Stückzahl
          <input accept="image/*,.heic,.heif" aria-label="Foto für Stückzahl" capture="environment" className="absolute inset-0 h-full w-full opacity-0" disabled={busy} type="file" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file && !busy) {
              setCountUsed(false);
              count.mutate(file);
            }
          }} />
        </label>
        <p className="text-ink/70">Für die Zählung wird das Foto an OpenAI gesendet. Es wird nicht in die Galerie übernommen.</p>
        {count.isPending ? <p role="status">Foto wird ausgewertet.</p> : null}
        {count.data && count.data.quantity == null ? <p role="status">Keine eindeutige Anzahl erkannt. Du kannst manuell zählen.</p> : null}
        {suggestedQuantity != null && !countUsed ? <Button className="mt-2" disabled={busy} onClick={() => {
          set("quantity", String(suggestedQuantity));
          setCountUsed(true);
        }} type="button">Vorschlag übernehmen ({suggestedQuantity})</Button> : null}
      </div>
      <label className="block space-y-1">
        <span className="text-sm">Artikelinformationen {draft.suggested_description ? "(KI-Vorschlag, bitte prüfen)" : "(optional)"}</span>
        <textarea aria-label="Artikelinformationen" className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
          disabled={busy} maxLength={2000} onChange={(event) => set("description", event.target.value)} rows={2} value={description} />
      </label>
      {error ? <p className="text-sm text-danger" role="alert">{error.message}</p> : null}
      {message ? <p className="text-sm text-success" role="status">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={busy || !title.trim() || !validQuantity} type="submit">Artikel speichern</Button>
        <Button className="min-h-11 border border-border bg-surface text-ink" disabled={busy || !validQuantity} onClick={() => save.mutate()} type="button">
          {onDeferred ? "Als Entwurf später fertigstellen" : "Entwurf speichern"}
        </Button>
      </div>
    </form>
  );
}
