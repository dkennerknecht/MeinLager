"use client";

import Link from "next/link";
import { Layers3, PackageOpen } from "lucide-react";
import { useParams } from "next/navigation";

import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useShelf } from "@/features/storage/hooks";

export default function ShelfPage() {
  const params = useParams<{ id: string }>();
  const { data } = useShelf(params.id);
  const shelf = data as
    | {
        code?: string;
        level_code?: string | null;
        row_code?: string | null;
        drawers?: Array<{ id: string; code?: string | null; label?: string | null }>;
        items?: Array<{ item_id: string; item_name: string; manufacturer?: string | null }>;
      }
    | undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Shelf ${shelf?.code ?? params.id}`}
        subtitle="Shelf-Inhalt"
        description="Drawer und alle direkt diesem Shelf zugeordneten Artikel."
        meta={[`Level ${shelf?.level_code || "-"}`, `Row ${shelf?.row_code || "-"}`]}
      />
      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard description="Alle Drawer unter diesem Shelf mit direktem Wechsel in die Inhaltsansicht." icon={Layers3} title="Drawer">
          <div className="space-y-3">
            {shelf?.drawers?.map((drawer) => (
              <DataRow
                action={
                  <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/storage/drawers/${drawer.id}`}>
                    Öffnen
                  </Link>
                }
                description={drawer.label || "Ohne Label"}
                key={drawer.id}
                meta={<StatusPill tone="accent">Drawer</StatusPill>}
                title={drawer.code || drawer.id}
              />
            ))}
            {!shelf?.drawers?.length ? <p className="text-sm text-ink/68">Noch keine Drawer auf diesem Shelf vorhanden.</p> : null}
          </div>
        </SectionCard>
        <SectionCard description="Alle Artikel, die aktuell direkt diesem Shelf zugeordnet sind." icon={PackageOpen} title="Inhalt">
          <div className="space-y-3">
            {shelf?.items?.map((item) => (
              <DataRow
                action={
                  <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/items/${item.item_id}`}>
                    Artikel öffnen
                  </Link>
                }
                description={item.manufacturer || "Ohne Hersteller"}
                key={item.item_id}
                title={item.item_name}
              />
            ))}
            {!shelf?.items?.length ? <p className="text-sm text-ink/68">Diesem Shelf sind aktuell keine Artikel direkt zugeordnet.</p> : null}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
