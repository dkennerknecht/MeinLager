"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, Layers3, PackageOpen, Warehouse } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { createBin, createDrawer, createLocation, createShelf } from "@/features/storage/api";
import { useStorageOverview } from "@/features/storage/hooks";

type StorageOverview = {
  locations?: Array<{
    id: string;
    name: string;
    code?: string | null;
    shelves: Array<{
      id: string;
      code: string;
      level_code?: string | null;
      row_code?: string | null;
      drawers?: Array<{ id: string; code?: string | null; label?: string | null }>;
      items?: Array<{ item_id: string; item_name: string; manufacturer?: string | null }>;
    }>;
  }>;
};

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none";

export default function StoragePage() {
  const queryClient = useQueryClient();
  const { data } = useStorageOverview();
  const locations = (data as StorageOverview | undefined)?.locations ?? [];
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shelves = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves.map((shelf) => ({
          id: shelf.id,
          label: `${location.code || location.name} / ${shelf.code}`
        }))
      ),
    [locations]
  );

  const drawers = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves.flatMap((shelf) =>
          (shelf.drawers ?? []).map((drawer) => ({
            id: drawer.id,
            label: `${location.code || location.name} / ${shelf.code} / ${drawer.code || drawer.label || drawer.id}`
          }))
        )
      ),
    [locations]
  );

  const shelfCount = shelves.length;
  const drawerCount = drawers.length;
  const assignedItems = locations.reduce(
    (sum, location) => sum + location.shelves.reduce((inner, shelf) => inner + (shelf.items?.length ?? 0), 0),
    0
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["storage-overview"] });
  };

  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [shelfLocationId, setShelfLocationId] = useState("");
  const [shelfCode, setShelfCode] = useState("");
  const [shelfLevelCode, setShelfLevelCode] = useState("");
  const [shelfRowCode, setShelfRowCode] = useState("");
  const [drawerShelfId, setDrawerShelfId] = useState("");
  const [drawerCode, setDrawerCode] = useState("");
  const [drawerLabel, setDrawerLabel] = useState("");
  const [binShelfId, setBinShelfId] = useState("");
  const [binDrawerId, setBinDrawerId] = useState("");
  const [binCode, setBinCode] = useState("");
  const [binLabel, setBinLabel] = useState("");

  const locationMutation = useMutation({
    mutationFn: () => createLocation({ name: locationName, code: locationCode || undefined }),
    onSuccess: async () => {
      setLocationName("");
      setLocationCode("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const shelfMutation = useMutation({
    mutationFn: () =>
      createShelf({
        location_id: shelfLocationId,
        code: shelfCode,
        level_code: shelfLevelCode || undefined,
        row_code: shelfRowCode || undefined
      }),
    onSuccess: async () => {
      setShelfCode("");
      setShelfLevelCode("");
      setShelfRowCode("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const drawerMutation = useMutation({
    mutationFn: () => createDrawer({ shelf_id: drawerShelfId, code: drawerCode, label: drawerLabel || undefined }),
    onSuccess: async () => {
      setDrawerCode("");
      setDrawerLabel("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const binMutation = useMutation({
    mutationFn: () =>
      createBin({
        shelf_id: binShelfId || undefined,
        drawer_id: binDrawerId || undefined,
        code: binCode,
        label: binLabel || undefined
      }),
    onSuccess: async () => {
      setBinCode("");
      setBinLabel("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lager"
        subtitle="Storage Overview"
        description="Visuelle Hierarchie von Location über Shelf und Drawer bis zu den belegten Artikeln."
        meta={[`${locations.length} Locations`, `${shelfCount} Shelves`, `${drawerCount} Drawer`]}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Warehouse} label="Locations" tone="accent" value={locations.length} />
        <StatCard icon={Layers3} label="Shelves" value={shelfCount} />
        <StatCard icon={Archive} label="Drawer" value={drawerCount} />
        <StatCard icon={PackageOpen} label="Zuordnungen" value={assignedItems} />
      </div>
      {errorMessage ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorMessage}</p> : null}
      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard description="Stammdaten für Location, Shelf, Drawer und Bin direkt in einem Block pflegen." icon={Warehouse} title="Lagerstruktur anlegen">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-3xl border border-border/80 bg-surface/60 p-4">
              <h3 className="text-base font-semibold">Location</h3>
              <input className={inputClassName} onChange={(event) => setLocationName(event.target.value)} placeholder="Name" value={locationName} />
              <input className={inputClassName} onChange={(event) => setLocationCode(event.target.value)} placeholder="Code" value={locationCode} />
              <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!locationName || locationMutation.isPending} onClick={() => locationMutation.mutate()} type="button">
                Location speichern
              </button>
            </div>
            <div className="space-y-3 rounded-3xl border border-border/80 bg-surface/60 p-4">
              <h3 className="text-base font-semibold">Shelf</h3>
              <select className={inputClassName} value={shelfLocationId} onChange={(event) => setShelfLocationId(event.target.value)}>
                <option value="">Location wählen</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.code || location.name}
                  </option>
                ))}
              </select>
              <input className={inputClassName} onChange={(event) => setShelfCode(event.target.value)} placeholder="Shelf Code" value={shelfCode} />
              <div className="grid gap-3 sm:grid-cols-2">
                <input className={inputClassName} onChange={(event) => setShelfLevelCode(event.target.value)} placeholder="Level Code" value={shelfLevelCode} />
                <input className={inputClassName} onChange={(event) => setShelfRowCode(event.target.value)} placeholder="Row Code" value={shelfRowCode} />
              </div>
              <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!shelfLocationId || !shelfCode || shelfMutation.isPending} onClick={() => shelfMutation.mutate()} type="button">
                Shelf speichern
              </button>
            </div>
            <div className="space-y-3 rounded-3xl border border-border/80 bg-surface/60 p-4">
              <h3 className="text-base font-semibold">Drawer</h3>
              <select className={inputClassName} value={drawerShelfId} onChange={(event) => setDrawerShelfId(event.target.value)}>
                <option value="">Shelf wählen</option>
                {shelves.map((shelf) => (
                  <option key={shelf.id} value={shelf.id}>
                    {shelf.label}
                  </option>
                ))}
              </select>
              <input className={inputClassName} onChange={(event) => setDrawerCode(event.target.value)} placeholder="Drawer Code" value={drawerCode} />
              <input className={inputClassName} onChange={(event) => setDrawerLabel(event.target.value)} placeholder="Label" value={drawerLabel} />
              <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!drawerShelfId || !drawerCode || drawerMutation.isPending} onClick={() => drawerMutation.mutate()} type="button">
                Drawer speichern
              </button>
            </div>
            <div className="space-y-3 rounded-3xl border border-border/80 bg-surface/60 p-4">
              <h3 className="text-base font-semibold">Bin</h3>
              <select className={inputClassName} value={binShelfId} onChange={(event) => setBinShelfId(event.target.value)}>
                <option value="">Shelf optional</option>
                {shelves.map((shelf) => (
                  <option key={shelf.id} value={shelf.id}>
                    {shelf.label}
                  </option>
                ))}
              </select>
              <select className={inputClassName} value={binDrawerId} onChange={(event) => setBinDrawerId(event.target.value)}>
                <option value="">Drawer optional</option>
                {drawers.map((drawer) => (
                  <option key={drawer.id} value={drawer.id}>
                    {drawer.label}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input className={inputClassName} onChange={(event) => setBinCode(event.target.value)} placeholder="Bin Code" value={binCode} />
                <input className={inputClassName} onChange={(event) => setBinLabel(event.target.value)} placeholder="Label" value={binLabel} />
              </div>
              <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!binCode || binMutation.isPending} onClick={() => binMutation.mutate()} type="button">
                Bin speichern
              </button>
            </div>
          </div>
        </SectionCard>
        <SectionCard description="Direkte Navigation durch die Lagerhierarchie mit sichtbarer Belegung pro Shelf." icon={Layers3} title="Hierarchie">
          {locations.length === 0 ? (
            <EmptyState title="Keine Lagerorte" description="Lege Lagerorte und Regale an, um Labels und Navigation zu nutzen." />
          ) : (
            <div className="space-y-4">
              {locations.map((location) => (
                <div className="rounded-[28px] border border-border/85 bg-white/85 p-5" key={location.id}>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">{location.name}</h2>
                      <p className="text-sm text-ink/68">{location.code || "Ohne Code"}</p>
                    </div>
                    <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accentDark">
                      {location.shelves.length} Shelves
                    </span>
                  </div>
                  <div className="space-y-3">
                    {location.shelves.map((shelf) => (
                      <DataRow
                        action={
                          <div className="flex flex-wrap gap-2">
                            <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/storage/shelves/${shelf.id}`}>
                              Shelf öffnen
                            </Link>
                            {(shelf.drawers ?? []).slice(0, 3).map((drawer) => (
                              <Link className="rounded-full border border-border px-3 py-1 text-xs" href={`/storage/drawers/${drawer.id}`} key={drawer.id}>
                                {drawer.code || drawer.label}
                              </Link>
                            ))}
                          </div>
                        }
                        description={`Level ${shelf.level_code || "-"} · Row ${shelf.row_code || "-"} · ${(shelf.drawers ?? []).length} Drawer`}
                        key={shelf.id}
                        meta={`${(shelf.items ?? []).length} zugeordnete Artikel`}
                        title={`Shelf ${shelf.code}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
