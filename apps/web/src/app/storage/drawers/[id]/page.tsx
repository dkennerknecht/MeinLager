"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Minus, PackageOpen, Plus } from "lucide-react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { CaptureStartLink } from "@/features/capture/capture-access";
import { updateItem } from "@/features/items/api";
import { adjustDrawerBinCount } from "@/features/storage/api";
import { FreeBinActions } from "@/features/storage/free-bin-actions";
import { useDrawer } from "@/features/storage/hooks";
import { getApiUrl } from "@/lib/env";
import { isNotFoundError } from "@/lib/api";

export default function DrawerPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useDrawer(params.id);
  const queryClient = useQueryClient();
  const [binTarget, setBinTarget] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const drawer = data as {
    code?: string;
    bin_count?: number;
    bins?: Array<{ id: string; code?: string | null }>;
    items?: Array<{
      item_id: string;
      item_name: string;
      manufacturer?: string | null;
      title_image_url?: string | null;
      location_id?: string | null;
      shelf_id?: string | null;
      drawer_id?: string | null;
      bin_id?: string | null;
      bin_code?: string | null;
      storage_path?: string | null;
    }>;
  } | undefined;

  const currentBinCount = drawer?.bin_count ?? 0;

  useEffect(() => {
    setBinTarget(String(currentBinCount));
  }, [currentBinCount]);

  const adjustMutation = useMutation({
    mutationFn: (targetCount: number) => adjustDrawerBinCount(params.id, { target_count: targetCount, code_prefix: "" }),
    onSuccess: async (response) => {
      setMessage(`Fachanzahl angepasst. ${response.count} Fächer aktiv. Betroffene Artikel wurden auf Eingehend gesetzt.`);
      setBinTarget(String(response.count));
      await queryClient.invalidateQueries({ queryKey: ["drawer", params.id] });
      await queryClient.invalidateQueries({ queryKey: ["shelf"] });
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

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

  const applyBinTarget = (value: number) => {
    const normalized = Math.max(0, value);
    setBinTarget(String(normalized));
    adjustMutation.mutate(normalized);
  };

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
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[120px] flex-1 space-y-1.5">
                <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Fachanzahl</span>
                <input
                  className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                  inputMode="numeric"
                  min="0"
                  onChange={(event) => setBinTarget(event.target.value)}
                  type="number"
                  value={binTarget || String(currentBinCount)}
                />
              </label>
              <button
                className="inline-flex h-[50px] w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-ink transition hover:border-accent/45 hover:text-accent"
                onClick={() => applyBinTarget((Number(binTarget || currentBinCount) || 0) - 1)}
                type="button"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                className="inline-flex h-[50px] w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-ink transition hover:border-accent/45 hover:text-accent"
                onClick={() => applyBinTarget((Number(binTarget || currentBinCount) || 0) + 1)}
                type="button"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                className="rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-contrast shadow-sm transition hover:opacity-95 disabled:opacity-50"
                disabled={adjustMutation.isPending}
                onClick={() => applyBinTarget(Number(binTarget || currentBinCount) || 0)}
                type="button"
              >
                Anwenden
              </button>
            </div>
            <p className="text-xs text-ink/58">Wenn Fächer reduziert werden, verlieren betroffene Artikel ihre genaue Platzzuweisung und wechseln auf Eingehend.</p>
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
