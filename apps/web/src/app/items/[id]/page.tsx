"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { CustomFieldsPanel } from "@/components/items/custom-fields-panel";
import { ImageCountPanel } from "@/components/items/image-count-panel";
import { MovementForm } from "@/components/items/movement-form";
import { ReservationForm } from "@/components/items/reservation-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import {
  countItemFromImage,
  createMovement,
  createReservation,
  updateItemAttributes,
  uploadItemImage
} from "@/features/items/api";
import { useItem } from "@/features/items/hooks";

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data, isLoading } = useItem(params.id);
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

  const storagePath =
    [data.storage?.location?.code, data.storage?.shelf?.code, data.storage?.drawer?.code, data.storage?.bin?.code]
      .filter(Boolean)
      .join(" / ") || "Kein fester Platz";

  return (
    <div className="space-y-6">
      <PageHeader title={data.name} description={data.description || "Keine Beschreibung hinterlegt."} />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Aktueller Bestand" value={data.current_stock} />
        <StatCard label="Reserviert" value={data.reserved_stock} />
        <StatCard label="Verfuegbar" value={data.available_stock} />
      </div>
      {statusMessage ? <p className="text-sm text-emerald-700">{statusMessage}</p> : null}
      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      {data.missing_required_attributes?.length ? (
        <Card className="border-amber-300 bg-amber-50">
          <Badge>Warnung</Badge>
          <p className="mt-3 text-sm">Pflichtattribute fehlen: {data.missing_required_attributes.join(", ")}</p>
        </Card>
      ) : null}
      <Card>
        <h2 className="text-lg font-semibold">Stammdaten</h2>
        <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <p>Hersteller: {data.manufacturer || "Nicht gesetzt"}</p>
          <p>Einheit: {data.unit}</p>
          <p>Mindestbestand: {data.minimum_stock ?? "-"}</p>
          <p>Lagerpfad: {storagePath}</p>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <MovementForm onSubmit={(values) => movementMutation.mutate(values)} />
        <ReservationForm onSubmit={(values) => reservationMutation.mutate(values)} />
        <CustomFieldsPanel
          attributes={data.attribute_values ?? []}
          message={statusMessage}
          onSubmit={(payload) => attributeMutation.mutate(payload)}
          pending={attributeMutation.isPending}
        />
        <ImageCountPanel error={errorMessage} onFile={(file) => aiMutation.mutate(file)} result={aiResult} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h3 className="mb-3 text-lg font-semibold">Bilder</h3>
          <UploadDropzone label="Artikelbild hochladen" onFile={(file) => imageMutation.mutate(file)} />
          <div className="mt-4 space-y-2 text-sm">
            {(data.images ?? []).map((image) => (
              <p key={image.id}>{image.original_name}</p>
            ))}
            {!data.images?.length ? <p className="text-ink/70">Noch keine Bilder vorhanden.</p> : null}
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 text-lg font-semibold">Reservierungen</h3>
          <div className="space-y-2 text-sm">
            {(data.reservations ?? []).map((reservation) => (
              <p key={reservation.id}>
                {reservation.target_label}: {reservation.quantity} ({reservation.status})
              </p>
            ))}
            {!data.reservations?.length ? <p className="text-ink/70">Noch keine Reservierungen vorhanden.</p> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
