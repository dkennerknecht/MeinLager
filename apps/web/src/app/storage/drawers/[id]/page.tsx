"use client";

import { useState } from "react";
import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { CaptureStartLink } from "@/features/capture/capture-access";
import { updateItem } from "@/features/items/api";
import { DrawerBinCountEditor } from "@/features/storage/drawer-bin-count-editor";
import { FreeBinActions } from "@/features/storage/free-bin-actions";
import { useDrawer } from "@/features/storage/hooks";
import { getApiUrl } from "@/lib/env";
import { isNotFoundError } from "@/lib/api";

export default function DrawerPage() {
  const params = useParams<{ id: string }>();
  const { data: drawer, isLoading, error } = useDrawer(params.id);
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const moveItemMutation = useMutation({
    mutationFn: ({
      item,
      binId,
    }: {
      item: NonNullable<NonNullable<typeof drawer>["items"]>[number];
      binId: string | null;
    }) =>
      updateItem(item.item_id, {
        location_id: item.location_id ?? null,
        shelf_id: item.shelf_id ?? null,
        drawer_id: item.drawer_id ?? params.id,
        bin_id: binId,
      }),
    onSuccess: async () => {
      setMessage("Fach wurde angepasst.");
      await queryClient.invalidateQueries({ queryKey: ["drawer", params.id] });
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  const removeItemFromDrawerMutation = useMutation({
    mutationFn: (item: NonNullable<NonNullable<typeof drawer>["items"]>[number]) =>
      updateItem(item.item_id, {
        location_id: item.location_id ?? null,
        shelf_id: item.shelf_id ?? null,
        drawer_id: null,
        bin_id: null,
      }),
    onSuccess: async () => {
      setMessage("Artikel wurde aus der Schublade entfernt.");
      await queryClient.invalidateQueries({ queryKey: ["drawer", params.id] });
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  if (isLoading && !drawer) {
    return <p>Lade Schublade...</p>;
  }

  if (isNotFoundError(error)) {
    return <NotFoundPanel kind="drawer" missingId={params.id} />;
  }

  if (error && !drawer) {
    return <p className="text-sm text-danger">{error.message}</p>;
  }

  if (!drawer) {
    return <NotFoundPanel kind="drawer" missingId={params.id} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        action={<CaptureStartLink id={params.id} kind="drawer" />}
        title={`Schublade ${drawer?.code ?? params.id}`}
        subtitle="Schubladeninhalt"
        description="Inhalt der ausgewählten Schublade inklusive aller belegten Plätze."
      />
      <SectionCard description="Alle dieser Schublade zugeordneten Artikel in einer kompakten Inhaltsansicht." icon={PackageOpen} title="Schubladeninhalt">
        <div className="space-y-3">
          <FreeBinActions bins={drawer?.bins} id={params.id} items={drawer?.items} kind="drawer" />
          <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
            <DrawerBinCountEditor count={drawer.bins.length} drawerId={params.id} key={params.id} />
            {message ? (
              <div
                className={
                  message.includes("angepasst") || message.includes("entfernt")
                    ? "rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-xs font-medium text-success"
                    : "rounded-xl border border-danger/25 bg-danger-soft/40 px-3 py-2 text-xs font-medium text-danger"
                }
              >
                {message}
              </div>
            ) : null}
          </div>
          {drawer?.items?.map((item) => (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-strong p-4 transition hover:border-accent/25 md:flex-row md:items-start md:justify-between" key={item.item_id}>
              <div className="flex items-start gap-3">
                <div className="relative h-14 w-14 overflow-hidden rounded-xl border border-border bg-surface">
                  {item.title_image_url ? (
                    <Image alt={item.item_name} className="object-cover" fill sizes="56px" src={getApiUrl(item.title_image_url)} unoptimized />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-medium text-ink/35">IMG</div>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="text-base font-semibold text-ink">{item.item_name}</div>
                  <div className="text-sm leading-6 text-ink/64">{item.manufacturer || "Ohne Hersteller"}</div>
                </div>
              </div>
              <div className="flex flex-col items-start gap-3 md:items-end">
                {item.storage_path ? <div className="text-xs text-ink/58">{item.storage_path}</div> : null}
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {drawer?.bins?.length ? (
                    <select
                      className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink outline-hidden transition focus:border-accent/45"
                      disabled={moveItemMutation.isPending}
                      onChange={(event) => moveItemMutation.mutate({ item, binId: event.target.value || null })}
                      value={item.bin_id ?? ""}
                    >
                      <option value="">Ohne Fach</option>
                      {drawer.bins.map((bin) => (
                        <option key={bin.id} value={bin.id}>
                          Fach {bin.code}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <button
                    className="rounded-xl border border-border px-3 py-1.5 text-sm font-medium transition hover:border-danger/45 hover:text-danger disabled:opacity-50"
                    disabled={removeItemFromDrawerMutation.isPending}
                    onClick={() => removeItemFromDrawerMutation.mutate(item)}
                    type="button"
                  >
                    Entfernen
                  </button>
                  <Link className="rounded-xl border border-border px-3 py-1.5 text-sm font-medium" href={`/items/${item.item_id}`}>
                    Artikel öffnen
                  </Link>
                </div>
              </div>
            </div>
          ))}
          {!drawer?.items?.length ? <p className="text-sm text-ink/68">Diese Schublade ist aktuell leer.</p> : null}
        </div>
      </SectionCard>
    </div>
  );
}
