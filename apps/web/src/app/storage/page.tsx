"use client";

import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useStorageOverview } from "@/features/storage/hooks";

export default function StoragePage() {
  const { data } = useStorageOverview();
  const locations = (data as { locations?: Array<{ id: string; name: string; shelves: Array<{ id: string; code: string }> }> } | undefined)?.locations ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Storage Overview" description="Locations, Shelves und Drawer-Inhalte fuer schnelle Navigation." />
      {locations.length === 0 ? <EmptyState title="Keine Lagerorte" description="Lege Lagerorte und Regale an, um Labels und Navigation zu nutzen." /> : null}
      <div className="grid gap-4">
        {locations.map((location) => (
          <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={location.id}>
            <h2 className="text-xl font-semibold">{location.name}</h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {location.shelves.map((shelf) => (
                <Link className="rounded-full border border-border px-4 py-2 text-sm" href={`/storage/shelves/${shelf.id}`} key={shelf.id}>
                  Shelf {shelf.code}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
