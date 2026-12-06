"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Layers3, Link2, Minus, PackageOpen, Plus, Search } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { updateItem } from "@/features/items/api";
import { useItems } from "@/features/items/hooks";
import { adjustDrawerBinCount } from "@/features/storage/api";
import { FreeBinActions } from "@/features/storage/free-bin-actions";
import { compareStorageCodes, getShelfGroupCode } from "@/features/storage/grouping";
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
  const searchParams = useSearchParams();
  const { data, isLoading, error } = useStorageLocation(params.id);
  const queryClient = useQueryClient();
  const [selectedDrawerId, setSelectedDrawerId] = useState<string | null>(null);
  const [assignQuery, setAssignQuery] = useState("");
  const [assignmentMessage, setAssignmentMessage] = useState<string | null>(null);
  const [binTarget, setBinTarget] = useState("");
  const [selectedBinId, setSelectedBinId] = useState<string | null>(null);
  const selectedShelfGroup = (searchParams.get("group") ?? "").trim().toUpperCase();

  const location = data as LocationDetail | undefined;

  const shelves = useMemo(
    () =>
      [...(location?.shelves ?? [])]
        .sort((left, right) => compareStorageCodes(left.code, right.code))
        .map((shelf) => ({
          ...shelf,
          drawers: [...(shelf.drawers ?? [])].sort((left, right) => compareStorageCodes(left.code, right.code)),
          layout_blocks: [...(shelf.layout_blocks ?? [])].sort((left, right) => left.position - right.position),
        })),
    [location?.shelves]
  );

  const filteredShelves = useMemo(() => {
    if (!selectedShelfGroup) {
      return shelves;
    }
    return shelves.filter((shelf) => getShelfGroupCode(shelf.code) === selectedShelfGroup);
  }, [selectedShelfGroup, shelves]);

  const flattenedDrawers = useMemo<DrawerWithShelf[]>(
    () =>
      filteredShelves.flatMap((shelf) =>
        (shelf.drawers ?? []).map((drawer) => ({
          ...drawer,
          shelf_id: shelf.id,
          shelf_code: shelf.code,
          shelf_label: shelf.label,
        }))
      ),
    [filteredShelves]
  );

  const groupedLayoutShelves = useMemo(
    () =>
      selectedShelfGroup
        ? [...filteredShelves]
            .sort((left, right) => compareStorageCodes(right.code, left.code))
            .filter((shelf) => (shelf.layout_blocks?.length ?? 0) > 0)
            .map((shelf) => {
              const sortedDrawers = [...(shelf.drawers ?? [])].sort((left, right) => compareStorageCodes(left.code, right.code));
              const layoutBlocks = [...(shelf.layout_blocks ?? [])].sort((left, right) => left.position - right.position);
              let offset = 0;
              const layoutSlices = layoutBlocks.map((block) => {
                const slotCount = block.rows * block.columns;
                const assignedDrawers = sortedDrawers.slice(offset, offset + slotCount);
                offset += slotCount;
                return { ...block, slotCount, assignedDrawers };
              });
              const visibleCount = layoutBlocks.reduce((sum, block) => sum + block.rows * block.columns, 0);
              const hiddenDrawerCount = Math.max(0, sortedDrawers.length - visibleCount);
              return { ...shelf, sortedDrawers, layoutBlocks, layoutSlices, hiddenDrawerCount };
            })
        : [],
    [filteredShelves, selectedShelfGroup]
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
    if (selectedDrawerId) {
      return items.filter((item) => item.drawer_id === selectedDrawerId);
    }
    if (!selectedShelfGroup) {
      return items;
    }
    const visibleShelfIds = new Set(filteredShelves.map((shelf) => shelf.id));
    return items.filter((item) => (item.shelf_id ? visibleShelfIds.has(item.shelf_id) : false));
  }, [filteredShelves, location?.items, selectedDrawerId, selectedShelfGroup]);

  useEffect(() => {
    if (!selectedDrawerId) {
      return;
    }
    if (!flattenedDrawers.some((drawer) => drawer.id === selectedDrawerId)) {
      setSelectedDrawerId(null);
    }
  }, [flattenedDrawers, selectedDrawerId]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title={location?.code ? `${location.code} · ${location.name}` : location?.name ?? "Lagerort"}
        subtitle={selectedShelfGroup ? `Lagerort · Gruppe ${selectedShelfGroup}` : "Lagerort"}
        meta={[
          `${filteredShelves.length} Regale`,
          `${flattenedDrawers.length} Schubladen`,
          `${drawerStats.free} frei`,
          `${drawerStats.partial} teilweise`,
          `${drawerStats.full} belegt`,
          `${visibleItems.length} Artikel`,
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
            {selectedShelfGroup ? (
              <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2">
                <p className="text-xs font-semibold text-ink/72">Aktiver Gruppenfilter: {selectedShelfGroup}</p>
                <Link
                  className="rounded-lg border border-border bg-surface-strong px-2.5 py-1 text-xs font-semibold text-ink transition hover:border-accent/45 hover:text-accent"
                  href={`/storage/locations/${params.id}`}
                >
                  Filter aufheben
                </Link>
              </div>
            ) : null}
            {selectedShelfGroup && groupedLayoutShelves.length
              ? groupedLayoutShelves.map((shelf) => (
                  <div className="space-y-3 rounded-xl border border-border bg-surface p-3" key={shelf.id}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">{shelf.label ? `${shelf.code} · ${shelf.label}` : `Regal ${shelf.code}`}</p>
                      <span className="text-xs text-ink/58">{shelf.sortedDrawers.length} Schubladen</span>
                    </div>
                    <div className="space-y-4">
                      {shelf.layoutSlices.map((block, blockIndex) => (
                        <div className="space-y-2" key={`${shelf.id}-${block.position}-${blockIndex}`}>
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-ink">
                              {block.columns} x {block.rows}
                            </p>
                            <span className="text-xs text-ink/56">{block.slotCount} Plätze</span>
                          </div>
                          <div className="-mx-1 overflow-x-auto px-1 pb-1">
                            <div
                              className="grid min-w-max gap-2 sm:min-w-0 sm:gap-3"
                              style={{
                                gridTemplateColumns: `repeat(${block.columns}, minmax(4.75rem, 1fr))`
                              }}
                            >
                              {Array.from({ length: block.slotCount }).map((_, slotIndex) => {
                                const drawer = block.assignedDrawers[slotIndex];
                                if (!drawer) {
                                  return (
                                    <div
                                      aria-label="Freier Layout-Slot"
                                      className="min-h-[64px] rounded-xl border border-dashed border-border bg-surface-strong/55 px-2 py-2 sm:min-h-[76px]"
                                      key={`empty-${shelf.id}-${block.position}-${slotIndex}`}
                                    />
                                  );
                                }
                                const isSelected = selectedDrawerId === drawer.id;
                                return (
                                  <button
                                    aria-label={`Schublade ${drawer.code}, ${drawerCountLabel(drawer)} belegt`}
                                    className={cn(
                                      "flex min-h-[64px] flex-col items-start justify-between rounded-xl border px-2 py-2 text-left transition sm:min-h-[76px]",
                                      isSelected && "border-accent/60 ring-2 ring-accent/20",
                                      !isSelected && drawer.occupancy_state === "FULL" && "border-success/35 bg-success-soft/80",
                                      !isSelected && drawer.occupancy_state === "PARTIAL" && "border-warning/35 bg-warning-soft/80",
                                      !isSelected && (!drawer.occupancy_state || drawer.occupancy_state === "FREE") && "border-border bg-surface-strong"
                                    )}
                                    key={drawer.id}
                                    onClick={() => toggleDrawer(drawer.id)}
                                    type="button"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold text-ink">{drawer.code}</p>
                                      <p className="truncate text-[11px] text-ink/55">
                                        {shelf.code}-{drawer.code}
                                      </p>
                                    </div>
                                    <div className="flex w-full items-center justify-between gap-2">
                                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", occupancyDotClass(drawer.occupancy_state))} />
                                      <span className="truncate text-xs font-medium text-ink/70">{drawerCountLabel(drawer)}</span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ))}
                      {shelf.hiddenDrawerCount ? (
                        <p className="text-xs text-ink/60">{shelf.hiddenDrawerCount} weitere Schubladen außerhalb des Layouts vorhanden.</p>
                      ) : null}
                    </div>
                  </div>
                ))
              : flattenedDrawers.map((drawer) => (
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
                      <span className="min-w-[56px] text-right text-xs font-medium text-ink/72">{drawerCountLabel(drawer)}</span>
                    </div>
                  </button>
                ))}
            {!flattenedDrawers.length ? (
              <p className="text-sm text-ink/68">
                {selectedShelfGroup
                  ? `In Gruppe ${selectedShelfGroup} sind aktuell keine Schubladen vorhanden.`
                  : "Noch keine Schubladen in diesem Lagerort vorhanden."}
              </p>
            ) : null}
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
            {selectedDrawer ? <FreeBinActions bins={selectedDrawer.bins} id={selectedDrawer.id} items={visibleItems} kind="drawer" /> : null}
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
