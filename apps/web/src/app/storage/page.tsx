"use client";

import Link from "next/link";
import { useMemo } from "react";

import { Layers3 } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { useSession } from "@/components/ui/session-provider";
import { useStorageOverview } from "@/features/storage/hooks";
import { isAdmin } from "@/lib/roles";

type StorageOverview = {
  locations?: Array<{
    id: string;
    name: string;
    code?: string | null;
    shelves: Array<{
      id: string;
      code: string;
      label?: string | null;
      drawers?: Array<{ id: string; code?: string | null; label?: string | null }>;
      items?: Array<{ item_id: string; item_name: string; manufacturer?: string | null }>;
    }>;
  }>;
};

export default function StoragePage() {
  const { session } = useSession();
  const { data } = useStorageOverview();
  const locations = (data as StorageOverview | undefined)?.locations ?? [];
  const canManageStorage = isAdmin(session);

  const shelves = useMemo(
    () =>
      locations.flatMap((location) =>
        location.shelves.map((shelf) => ({
          id: shelf.id,
          label: `${location.code || location.name} / ${shelf.code}${shelf.label ? ` · ${shelf.label}` : ""}`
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
            label: `${location.code || location.name} / ${shelf.code} / ${drawer.code || drawer.id}`
          }))
        )
      ),
    [locations]
  );

  const shelfCount = shelves.length;
  const drawerCount = drawers.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lager"
        subtitle="Storage Overview"
        meta={[`${locations.length} Lagerorte`, `${shelfCount} Regale`, `${drawerCount} Schubladen`]}
        action={canManageStorage ? (
          <Link className="rounded-xl border border-border bg-surface-strong px-4 py-2.5 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent" href="/admin/storage">
            Lagerstruktur verwalten
          </Link>
        ) : null}
      />
      <SectionCard description="Direkte Navigation durch die Lagerhierarchie mit sichtbarer Belegung pro Regal." icon={Layers3} title="Hierarchie">
          {locations.length === 0 ? (
            <EmptyState title="Keine Lagerorte" description="Lege Lagerorte und Regale an, um Labels und Navigation zu nutzen." />
          ) : (
            <div className="space-y-4">
              {locations.map((location) => (
                <div className="rounded-2xl border border-border bg-surface-strong p-5" key={location.id}>
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">{location.name}</h2>
                      <p className="text-sm text-ink/68">{location.code || "Ohne Code"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-accent-strong">
                        {location.shelves.length} Regale
                      </span>
                      <Link
                        className="interactive-link rounded-xl border border-border bg-surface px-3 py-1.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        href={`/storage/locations/${location.id}`}
                      >
                        Lagerort öffnen
                      </Link>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {location.shelves.map((shelf) => (
                      <Link
                        className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        href={`/storage/shelves/${shelf.id}`}
                        key={shelf.id}
                      >
                        <DataRow
                          description={`${shelf.label || "Label fehlt"} · ${(shelf.drawers ?? []).length} Schubladen`}
                          interactive
                          meta={`${(shelf.items ?? []).length} zugeordnete Artikel`}
                          title={shelf.label ? `${shelf.code} · ${shelf.label}` : `Regal ${shelf.code}`}
                        />
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
      </SectionCard>
    </div>
  );
}
