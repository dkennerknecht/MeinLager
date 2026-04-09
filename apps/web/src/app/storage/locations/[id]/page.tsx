"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Layers3, Link2, Minus, PackageOpen, Plus, Search } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { updateItem } from "@/features/items/api";
import { useItems } from "@/features/items/hooks";
import { adjustDrawerBinCount } from "@/features/storage/api";
import { useStorageLocation } from "@/features/storage/hooks";
import { getApiUrl } from "@/lib/env";
import { isNotFoundError } from "@/lib/api";
import { cn } from "@/lib/utils";

type DrawerRef = {
  id: string;
  code?: string | null;
  item_count?: number | null;
  bin_count?: number | null;
  occupied_bin_count?: number | null;
  is_empty?: boolean | null;
  occupancy_state?: string | null;
  bins?: Array<{ id: string; code?: string | null }>;
};

type LocationShelf = {
  id: string;
  code?: string | null;
  label?: string | null;
  layout_blocks?: Array<{ rows: number; columns: number; position: number }>;
  drawers?: DrawerRef[];
};

type LocationItem = {
  item_id: string;
  item_name: string;
  manufacturer?: string | null;
  title_image_url?: string | null;
  location_id?: string | null;
  shelf_id?: string | null;
  drawer_id?: string | null;
  drawer_code?: string | null;
  bin_id?: string | null;
  bin_code?: string | null;
  storage_path?: string | null;
};

type LocationDetail = {
  id: string;
  name: string;
  code?: string | null;
  shelves?: LocationShelf[];
  items?: LocationItem[];
};

type DrawerWithShelf = DrawerRef & {
  shelf_id: string;
  shelf_code?: string | null;
  shelf_label?: string | null;
};

function occupancyDotClass(state?: string | null) {
  if (state === "FULL") {
    return "bg-success";
  }
  if (state === "PARTIAL") {
    return "bg-warning";
  }
  return "bg-ink/28";
}

function drawerCountLabel(drawer: DrawerRef) {
  if (drawer.bin_count) {
    return `${drawer.occupied_bin_count ?? 0}/${drawer.bin_count}`;
  }
  return `${drawer.item_count ?? 0}`;
}

export default function StorageLocationPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useStorageLocation(params.id);
  const queryClient = useQueryClient();
  const [selectedDrawerId, setSelectedDrawerId] = useState<string | null>(null);
  const [assignQuery, setAssignQuery] = useState("");
  const [assignmentMessage, setAssignmentMessage] = useState<string | null>(null);
  const [binTarget, setBinTarget] = useState("");
  const [selectedBinId, setSelectedBinId] = useState<string | null>(null);

  const location = data as LocationDetail | undefined;

  if (isLoading && !location) {
    return <p>Lade Lagerort...</p>;
  }

  if (isNotFoundError(error)) {
    return <NotFoundPanel kind="location" missingId={params.id} />;
  }

  if (error && !location) {
    return <p className="text-sm text-danger">{error.message}</p>;
  }

  if (!location) {
    return <NotFoundPanel kind="location" missingId={params.id} />;
  }

  const shelves = useMemo(
    () =>
      (location?.shelves ?? []).map((shelf) => ({
        ...shelf,
        drawers: [...(shelf.drawers ?? [])].sort((left, right) =>
          String(left.code ?? "").localeCompare(String(right.code ?? ""), undefined, { numeric: true })
        ),
        layout_blocks: [...(shelf.layout_blocks ?? [])].sort((left, right) => left.position - right.position),
      })),
    [location?.shelves]
  );

  const flattenedDrawers = useMemo<DrawerWithShelf[]>(
    () =>
      shelves.flatMap((shelf) =>
        (shelf.drawers ?? []).map((drawer) => ({
          ...drawer,
          shelf_id: shelf.id,
          shelf_code: shelf.code,
          shelf_label: shelf.label,
        }))
      ),
    [shelves]
  );

  const selectedDrawer = useMemo(
    () => flattenedDrawers.find((drawer) => drawer.id === selectedDrawerId) ?? null,
    [flattenedDrawers, selectedDrawerId]
  );

  const drawerStats = useMemo(
    () =>
      flattenedDrawers.reduce(
        (stats, drawer) => {
          if (drawer.occupancy_state === "FULL") {
            stats.full += 1;
          } else if (drawer.occupancy_state === "PARTIAL") {
            stats.partial += 1;
          } else {
            stats.free += 1;
          }
          return stats;
        },
        { free: 0, partial: 0, full: 0 }
      ),
    [flattenedDrawers]
  );

  const visibleItems = useMemo(() => {
    const items = location?.items ?? [];
    if (!selectedDrawerId) {
      return items;
    }
    return items.filter((item) => item.drawer_id === selectedDrawerId);
  }, [location?.items, selectedDrawerId]);

  useEffect(() => {
    setAssignmentMessage(null);
    setAssignQuery("");
    setBinTarget(selectedDrawer?.bin_count != null ? String(selectedDrawer.bin_count) : "0");
    setSelectedBinId(selectedDrawer?.bins?.[0]?.id ?? null);
  }, [selectedDrawer?.id, selectedDrawer?.bin_count, selectedDrawer?.bins]);

  const assignableItemsQuery = useItems(
    selectedDrawerId && assignQuery.trim().length > 0
      ? {
          q: assignQuery.trim(),
          limit: 8,
        }
      : undefined,
    { enabled: Boolean(selectedDrawerId && assignQuery.trim().length > 0) }
  );

  const assignableItems = useMemo(() => {
    if (!selectedDrawerId || !assignQuery.trim().length) {
      return [];
    }
    const items = (assignableItemsQuery.data ?? []) as Array<{
      id: string;
      name: string;
      manufacturer?: string | null;
      storage?: { drawer?: { id: string } | null; bin?: { id: string } | null } | null;
    }>;
    if (selectedDrawer?.bins?.length) {
      const targetBinId = selectedBinId ?? selectedDrawer.bins[0]?.id ?? null;
      return items.filter((item) => item.storage?.bin?.id !== targetBinId);
    }
    return items.filter((item) => item.storage?.drawer?.id !== selectedDrawerId);
  }, [assignQuery, assignableItemsQuery.data, selectedBinId, selectedDrawer, selectedDrawerId]);

  const assignItemMutation = useMutation({
    mutationFn: (itemId: string) =>
      updateItem(itemId, {
        location_id: location?.id ?? null,
        shelf_id: selectedDrawer?.shelf_id ?? null,
        drawer_id: selectedDrawerId,
        bin_id: selectedDrawer?.bins?.length ? selectedBinId ?? selectedDrawer.bins[0]?.id ?? null : null,
      }),
    onSuccess: async () => {
      const selectedBin = selectedDrawer?.bins?.find((bin) => bin.id === selectedBinId) ?? selectedDrawer?.bins?.[0] ?? null;
      setAssignmentMessage(`Artikel wurde Schublade ${selectedDrawer?.code}${selectedBin ? ` / Fach ${selectedBin.code}` : ""} zugeordnet.`);
      setAssignQuery("");
      await queryClient.invalidateQueries({ queryKey: ["storage-location", params.id] });
      if (selectedDrawerId) {
        await queryClient.invalidateQueries({ queryKey: ["drawer", selectedDrawerId] });
      }
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setAssignmentMessage(error.message),
  });

  const adjustBinsMutation = useMutation({
    mutationFn: (targetCount: number) => adjustDrawerBinCount(selectedDrawerId!, { target_count: targetCount, code_prefix: "" }),
    onSuccess: async (response) => {
      setAssignmentMessage(`Fachanzahl angepasst. ${response.count} Fächer aktiv.`);
      setBinTarget(String(response.count));
      await queryClient.invalidateQueries({ queryKey: ["storage-location", params.id] });
      if (selectedDrawerId) {
        await queryClient.invalidateQueries({ queryKey: ["drawer", selectedDrawerId] });
      }
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setAssignmentMessage(error.message),
  });

  const moveItemMutation = useMutation({
    mutationFn: ({ item, binId }: { item: LocationItem; binId: string | null }) =>
      updateItem(item.item_id, {
        location_id: item.location_id ?? location?.id ?? null,
        shelf_id: item.shelf_id ?? selectedDrawer?.shelf_id ?? null,
        drawer_id: item.drawer_id ?? selectedDrawerId,
        bin_id: binId,
      }),
    onSuccess: async () => {
      setAssignmentMessage("Fach wurde angepasst.");
      await queryClient.invalidateQueries({ queryKey: ["storage-location", params.id] });
      if (selectedDrawerId) {
        await queryClient.invalidateQueries({ queryKey: ["drawer", selectedDrawerId] });
      }
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setAssignmentMessage(error.message),
  });

  const removeItemFromDrawerMutation = useMutation({
    mutationFn: (item: LocationItem) =>
      updateItem(item.item_id, {
        location_id: item.location_id ?? location?.id ?? null,
        shelf_id: item.shelf_id ?? selectedDrawer?.shelf_id ?? null,
        drawer_id: null,
        bin_id: null,
      }),
    onSuccess: async () => {
      setAssignmentMessage("Artikel wurde aus der Schublade entfernt.");
      await queryClient.invalidateQueries({ queryKey: ["storage-location", params.id] });
      if (selectedDrawerId) {
        await queryClient.invalidateQueries({ queryKey: ["drawer", selectedDrawerId] });
      }
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (error: Error) => setAssignmentMessage(error.message),
  });

  const applyBinTarget = (value: number) => {
    if (!selectedDrawerId) {
      return;
    }
    const normalized = Math.max(0, value);
    setBinTarget(String(normalized));
    adjustBinsMutation.mutate(normalized);
  };

  const toggleDrawer = (drawerId: string) => {
    setSelectedDrawerId((current) => (current === drawerId ? null : drawerId));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={location?.code ? `${location.code} · ${location.name}` : location?.name ?? "Lagerort"}
        subtitle="Lagerort"
        meta={[
          `${location?.shelves?.length ?? 0} Regale`,
          `${flattenedDrawers.length} Schubladen`,
          `${drawerStats.free} frei`,
          `${drawerStats.partial} teilweise`,
          `${drawerStats.full} belegt`,
          `${location?.items?.length ?? 0} Artikel`,
          selectedDrawer ? `Aktiv ${selectedDrawer.shelf_code}-${selectedDrawer.code}` : "Alle Schubladen",
        ]}
        action={
          <Link className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent" href="/storage">
            Zur Übersicht
          </Link>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard icon={Layers3} title="Schubladen">
          <div className="space-y-2">
            {flattenedDrawers.map((drawer) => (
              <button
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface-strong px-3 py-3 text-left transition hover:border-accent/25",
                  selectedDrawerId === drawer.id && "border-accent/45 bg-accent-soft/40"
                )}
                key={drawer.id}
                onClick={() => toggleDrawer(drawer.id)}
                type="button"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold text-ink">{drawer.shelf_code || "-"}-{drawer.code || drawer.id}</div>
                  <div className="truncate text-xs text-ink/58">{drawer.shelf_label || "Ohne Regal-Label"}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", occupancyDotClass(drawer.occupancy_state))} />
                  <span className="min-w-[56px] text-right text-xs font-medium text-ink/72">
                    {drawer.bin_count ? `${drawer.occupied_bin_count ?? 0}/${drawer.bin_count}` : `${drawer.item_count ?? 0}`}
                  </span>
                </div>
              </button>
            ))}
            {!flattenedDrawers.length ? <p className="text-sm text-ink/68">Noch keine Schubladen in diesem Lagerort vorhanden.</p> : null}
          </div>
        </SectionCard>

        <SectionCard
          action={
            selectedDrawer ? (
              <button
                className="rounded-xl border border-border px-3 py-1.5 text-sm font-medium transition hover:border-accent/45 hover:text-accent"
                onClick={() => setSelectedDrawerId(null)}
                type="button"
              >
                Alle Inhalte
              </button>
            ) : null
          }
          icon={PackageOpen}
          title={selectedDrawer ? `Inhalt · ${selectedDrawer.shelf_code}-${selectedDrawer.code}` : "Inhalt"}
        >
          <div className="space-y-3">
            {selectedDrawer ? (
              <div className="space-y-3 rounded-xl border border-border bg-surface-strong p-4">
                <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="flex items-center gap-2">
                    <Search className="h-4 w-4 shrink-0 text-ink/55" />
                    <input
                      className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                      onChange={(event) => setAssignQuery(event.target.value)}
                      placeholder={`Artikel für ${selectedDrawer.shelf_code}-${selectedDrawer.code} suchen`}
                      value={assignQuery}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                    {selectedDrawer.bins?.length ? (
                      <>
                        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/48">Zielfach</span>
                        <select
                          className="h-[46px] rounded-xl border border-border bg-surface px-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                          onChange={(event) => setSelectedBinId(event.target.value)}
                          value={selectedBinId ?? selectedDrawer.bins[0]?.id ?? ""}
                        >
                          {selectedDrawer.bins.map((bin) => (
                            <option key={bin.id} value={bin.id}>
                              Fach {bin.code}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : null}
                    <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/48">Fächer</span>
                    <input
                      className="w-[84px] rounded-xl border border-border bg-surface px-3 py-3 text-center text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
                      inputMode="numeric"
                      min="0"
                      onChange={(event) => setBinTarget(event.target.value)}
                      type="number"
                      value={binTarget}
                    />
                    <button
                      className="inline-flex h-[46px] w-[42px] items-center justify-center rounded-xl border border-border bg-surface text-ink transition hover:border-accent/45 hover:text-accent"
                      onClick={() => applyBinTarget((Number(binTarget || selectedDrawer.bin_count || 0) || 0) - 1)}
                      type="button"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      className="inline-flex h-[46px] w-[42px] items-center justify-center rounded-xl border border-border bg-surface text-ink transition hover:border-accent/45 hover:text-accent"
                      onClick={() => applyBinTarget((Number(binTarget || selectedDrawer.bin_count || 0) || 0) + 1)}
                      type="button"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      className="rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-contrast shadow-sm transition hover:opacity-95 disabled:opacity-50"
                      disabled={adjustBinsMutation.isPending}
                      onClick={() => applyBinTarget(Number(binTarget || selectedDrawer.bin_count || 0) || 0)}
                      type="button"
                    >
                      Anwenden
                    </button>
                  </div>
                </div>
                {assignmentMessage ? (
                  <div
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-medium",
                      assignmentMessage.includes("zugeordnet") || assignmentMessage.includes("angepasst") || assignmentMessage.includes("entfernt")
                        ? "border-success/25 bg-success/10 text-success"
                        : "border-danger/25 bg-danger-soft/40 text-danger"
                    )}
                  >
                    {assignmentMessage}
                  </div>
                ) : null}
                {assignQuery.trim().length ? (
                  <div className="space-y-2">
                    {assignItemMutation.isPending || assignableItemsQuery.isLoading ? (
                      <p className="text-sm text-ink/60">Suche läuft…</p>
                    ) : null}
                    {!assignItemMutation.isPending && !assignableItemsQuery.isLoading && assignableItems.length ? (
                      assignableItems.map((item) => (
                        <DataRow
                          action={
                            <button
                              className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-sm font-medium transition hover:border-accent/45 hover:text-accent disabled:opacity-50"
                              disabled={assignItemMutation.isPending}
                              onClick={(event) => {
                                event.stopPropagation();
                                assignItemMutation.mutate(item.id);
                              }}
                              type="button"
                            >
                              <Link2 className="h-4 w-4" />
                              Zuordnen
                            </button>
                          }
                          description={item.manufacturer || "Ohne Hersteller"}
                          key={`assign-${item.id}`}
                          meta={<span className="text-xs text-ink/58">{item.storage?.drawer ? "Bereits anders einsortiert" : "Noch nicht einsortiert"}</span>}
                          title={item.name}
                        />
                      ))
                    ) : null}
                    {!assignItemMutation.isPending && !assignableItemsQuery.isLoading && !assignableItems.length ? (
                      <p className="text-sm text-ink/60">Keine passenden Artikel gefunden.</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-ink/56">Suche und Fachanzahl für die ausgewählte Schublade.</p>
                )}
              </div>
            ) : null}

            {visibleItems.map((item) => (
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
                  <div className="text-xs text-ink/58">{item.storage_path || "Kein fester Lagerpfad"}</div>
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    {selectedDrawer?.bins?.length && item.drawer_id === selectedDrawer.id ? (
                      <select
                        className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink outline-hidden transition focus:border-accent/45"
                        disabled={moveItemMutation.isPending}
                        onChange={(event) => moveItemMutation.mutate({ item, binId: event.target.value || null })}
                        value={item.bin_id ?? ""}
                      >
                        <option value="">Ohne Fach</option>
                        {selectedDrawer.bins.map((bin) => (
                          <option key={bin.id} value={bin.id}>
                            Fach {bin.code}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {selectedDrawer && item.drawer_id === selectedDrawer.id ? (
                      <button
                        className="rounded-xl border border-border px-3 py-1.5 text-sm font-medium transition hover:border-danger/45 hover:text-danger disabled:opacity-50"
                        disabled={removeItemFromDrawerMutation.isPending}
                        onClick={() => removeItemFromDrawerMutation.mutate(item)}
                        type="button"
                      >
                        Entfernen
                      </button>
                    ) : null}
                    <Link className="rounded-xl border border-border px-3 py-1.5 text-sm font-medium" href={`/items/${item.item_id}`}>
                      Artikel öffnen
                    </Link>
                  </div>
                </div>
              </div>
            ))}
            {!visibleItems.length ? (
              <p className="text-sm text-ink/68">
                {selectedDrawer ? "Diese Schublade ist aktuell leer." : "Diesem Lagerort sind aktuell keine Artikel zugeordnet."}
              </p>
            ) : null}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
