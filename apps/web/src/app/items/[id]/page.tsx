"use client";

import Link from "next/link";
import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Boxes, Camera, ClipboardCheck, Package, PackagePlus, ShieldCheck, Warehouse } from "lucide-react";
import { useParams } from "next/navigation";

import { CustomFieldsPanel } from "@/components/items/custom-fields-panel";
import { ImageCountPanel } from "@/components/items/image-count-panel";
import { MovementForm } from "@/components/items/movement-form";
import { ReservationForm } from "@/components/items/reservation-form";
import { DataRow } from "@/components/ui/data-row";
import { InfoList, InfoListItem } from "@/components/ui/info-list";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import {
  countItemFromImage,
  createMovement,
  createReservation,
  updateItemAttributes,
  uploadItemImage
} from "@/features/items/api";
import { useItem, useMeta } from "@/features/items/hooks";
import { cancelReservation, releaseReservation } from "@/features/reservations/api";
import { getNamedIcon } from "@/lib/icon-registry";

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data, isLoading } = useItem(params.id);
  const { data: meta } = useMeta();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{ result_count?: number | null; confidence?: number | null; status?: string } | null>(null);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["item", params.id] });
    await queryClient.invalidateQueries({ queryKey: ["items"] });
  };

  const movementMutation = useMutation({
    mutationFn: (payload: { quantity: number; movement_type: string; reason: string }) => createMovement(params.id, payload),
    onSuccess: async () => {
      setStatusMessage("Bestandsbewegung gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const reservationMutation = useMutation({
    mutationFn: (payload: { quantity: number; target_label: string }) => createReservation(params.id, payload),
    onSuccess: async () => {
      setStatusMessage("Reservierung gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const reservationStatusMutation = useMutation({
    mutationFn: ({ reservationId, action }: { reservationId: string; action: "release" | "cancel" }) =>
      action === "release" ? releaseReservation(reservationId) : cancelReservation(reservationId),
    onSuccess: async (_, variables) => {
      setStatusMessage(variables.action === "release" ? "Reservierung freigegeben." : "Reservierung storniert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const attributeMutation = useMutation({
    mutationFn: (payload: Array<Record<string, unknown>>) => updateItemAttributes(params.id, payload),
    onSuccess: async () => {
      setStatusMessage("Attribute gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const imageMutation = useMutation({
    mutationFn: (file: File) => uploadItemImage(params.id, file),
    onSuccess: async () => {
      setStatusMessage("Bild hochgeladen.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const aiMutation = useMutation({
    mutationFn: (file: File) => countItemFromImage(params.id, file),
    onSuccess: (result) => {
      setAiResult(result as { result_count?: number | null; confidence?: number | null; status?: string });
      setStatusMessage("AI-Vorschlag empfangen.");
      setErrorMessage(null);
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  if (isLoading || !data) {
    return <p>Lade Artikel...</p>;
  }

  const category = meta?.categories.find((entry) => entry.id === data.category_id);
  const itemType = meta?.item_types.find((entry) => entry.id === data.item_type_id);
  const CategoryIcon = getNamedIcon(category?.icon_name, "Boxes");
  const TypeIcon = getNamedIcon(itemType?.icon_name, "Package");
  const storagePath =
    [data.storage?.location?.code || data.storage?.location?.name, data.storage?.shelf?.code, data.storage?.drawer?.code, data.storage?.bin?.code]
      .filter(Boolean)
      .join(" / ") || "Kein fester Platz";
  const lowStock = data.minimum_stock !== null && data.minimum_stock !== undefined && data.current_stock <= data.minimum_stock;

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        subtitle={category?.name || "Ohne Kategorie"}
        description={data.description || "Keine Beschreibung hinterlegt."}
        meta={[
          itemType?.name || "Ohne Typ",
          data.manufacturer || "Ohne Hersteller",
          lowStock ? "Low Stock" : "Bestand stabil"
        ]}
        action={
          <div className="flex flex-wrap gap-3">
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/items">
              Zur Liste
            </Link>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={Warehouse} label="Aktueller Bestand" tone="accent" value={data.current_stock} />
        <StatCard icon={ShieldCheck} label="Reserviert" value={data.reserved_stock} />
        <StatCard icon={PackagePlus} label="Verfügbar" tone={lowStock ? "warning" : "default"} value={data.available_stock} />
      </div>
      {statusMessage ? <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{statusMessage}</p> : null}
      {errorMessage ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorMessage}</p> : null}
      {data.missing_required_attributes?.length ? (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-300 bg-amber-50/90 px-4 py-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Pflichtattribute fehlen</p>
            <p className="mt-1">Diese Felder sind für bestehende Artikel noch offen: {data.missing_required_attributes.join(", ")}</p>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <SectionCard description="Kernstammdaten, Kategorie und Lagerbezug in einer kompakten Übersicht." icon={Package} title="Überblick">
          <InfoList>
            <InfoListItem
              label="Kategorie"
              value={
                <span className="inline-flex items-center gap-2">
                  <CategoryIcon className="h-4 w-4 text-accentDark" />
                  {category?.name || "Nicht gesetzt"}
                </span>
              }
            />
            <InfoListItem
              label="Typ"
              value={
                <span className="inline-flex items-center gap-2">
                  <TypeIcon className="h-4 w-4 text-accentDark" />
                  {itemType?.name || "Nicht gesetzt"}
                </span>
              }
            />
            <InfoListItem label="Hersteller" value={data.manufacturer || "Nicht gesetzt"} />
            <InfoListItem label="Einheit" value={data.unit} />
            <InfoListItem label="Mindestbestand" value={data.minimum_stock ?? "-"} />
            <InfoListItem label="Lagerpfad" value={storagePath} />
          </InfoList>
        </SectionCard>
        <SectionCard description="Sichtbare Bestandslage und sofortige Bewertung." icon={ClipboardCheck} title="Bestandslage">
          <div className="space-y-3">
            <DataRow
              action={<StatusPill tone={lowStock ? "warning" : "success"}>{lowStock ? "Prüfen" : "Im Zielbereich"}</StatusPill>}
              description="Physical stock aus der Aggregation aller Stock Movements."
              meta={`${data.current_stock} ${data.unit}`}
              title="Current Stock"
            />
            <DataRow
              action={<StatusPill tone={data.reserved_stock > 0 ? "accent" : "neutral"}>{data.reserved_stock > 0 ? "Gebunden" : "Frei"}</StatusPill>}
              description="Aktive Reservierungen reduzieren den verfügbaren Bestand."
              meta={`${data.reserved_stock} ${data.unit}`}
              title="Reserved Stock"
            />
            <DataRow
              action={<StatusPill tone={lowStock ? "warning" : "success"}>{data.available_stock} verfügbar</StatusPill>}
              description="Entscheidend für Ausgaben, Reservierungen und Warnungen."
              meta={`${data.available_stock} ${data.unit}`}
              title="Available Stock"
            />
          </div>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <SectionCard description="Fest zugewiesener Lagerpfad oder bewusst mobiler Artikel ohne fixen Platz." icon={Boxes} title="Lagerplatz">
          <InfoList>
            <InfoListItem label="Location" value={data.storage?.location?.code || data.storage?.location?.name || "Nicht gesetzt"} />
            <InfoListItem label="Shelf" value={data.storage?.shelf?.code || "Nicht gesetzt"} />
            <InfoListItem label="Drawer" value={data.storage?.drawer?.code || data.storage?.drawer?.label || "Nicht gesetzt"} />
            <InfoListItem label="Bin" value={data.storage?.bin?.code || data.storage?.bin?.label || "Nicht gesetzt"} />
          </InfoList>
        </SectionCard>
        <SectionCard description="Direkte Arbeitsmodule für Eingang, Entnahme und Reservierung." icon={PackagePlus} title="Aktionen">
          <div className="grid gap-4">
            <MovementForm onSubmit={(values) => movementMutation.mutate(values)} />
            <ReservationForm onSubmit={(values) => reservationMutation.mutate(values)} />
          </div>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard description="Aktive und historische Reservierungen mit direkter Bearbeitung." icon={ShieldCheck} title="Reservierungen">
          <div className="space-y-3">
            {(data.reservations ?? []).map((reservation) => (
              <DataRow
                action={
                  reservation.status === "ACTIVE" ? (
                    <div className="flex gap-2">
                      <button
                        className="rounded-full border border-border px-3 py-1 text-xs"
                        onClick={() => reservationStatusMutation.mutate({ reservationId: reservation.id, action: "release" })}
                        type="button"
                      >
                        Freigeben
                      </button>
                      <button
                        className="rounded-full border border-border px-3 py-1 text-xs"
                        onClick={() => reservationStatusMutation.mutate({ reservationId: reservation.id, action: "cancel" })}
                        type="button"
                      >
                        Stornieren
                      </button>
                    </div>
                  ) : (
                    <StatusPill tone="neutral">{reservation.status}</StatusPill>
                  )
                }
                description={reservation.note || reservation.target_type || "Ohne Zusatzinfo"}
                key={reservation.id}
                meta={
                  <div className="flex flex-wrap gap-2">
                    <StatusPill tone={reservation.status === "ACTIVE" ? "accent" : "neutral"}>{reservation.status}</StatusPill>
                    <span>{reservation.quantity}</span>
                  </div>
                }
                title={reservation.target_label}
              />
            ))}
            {!data.reservations?.length ? <p className="text-sm text-ink/68">Noch keine Reservierungen vorhanden.</p> : null}
          </div>
        </SectionCard>
        <SectionCard description="Bilder hochladen und AI-Zählvorschlag direkt am Artikel prüfen." icon={Camera} title="Bilder und AI">
          <div className="space-y-4">
            <UploadDropzone label="Artikelbild hochladen" onFile={(file) => imageMutation.mutate(file)} />
            <div className="space-y-3">
              {(data.images ?? []).map((image) => (
                <DataRow description={image.relative_path} key={image.id} title={image.original_name} />
              ))}
              {!data.images?.length ? <p className="text-sm text-ink/68">Noch keine Bilder vorhanden.</p> : null}
            </div>
            <ImageCountPanel error={errorMessage} onFile={(file) => aiMutation.mutate(file)} result={aiResult} />
          </div>
        </SectionCard>
      </div>
      <SectionCard description="Globale Attribut-Sets wirken direkt auf diesen Artikel. Fehlende Pflichtwerte sind hier sichtbar und bearbeitbar." icon={ClipboardCheck} title="Attribute">
        <CustomFieldsPanel
          attributes={data.attribute_values ?? []}
          message={statusMessage}
          onSubmit={(payload) => attributeMutation.mutate(payload)}
          pending={attributeMutation.isPending}
        />
      </SectionCard>
    </div>
  );
}
