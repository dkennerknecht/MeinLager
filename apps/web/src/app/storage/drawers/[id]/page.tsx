"use client";

import { PackageOpen } from "lucide-react";
import { useParams } from "next/navigation";

import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { useDrawer } from "@/features/storage/hooks";

export default function DrawerPage() {
  const params = useParams<{ id: string }>();
  const { data } = useDrawer(params.id);
  const drawer = data as { code?: string; label?: string | null; items?: Array<{ item_id: string; item_name: string; manufacturer?: string | null }> } | undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Drawer ${drawer?.code ?? params.id}`}
        subtitle={drawer?.label || "Drawer-Inhalt"}
        description="Inhalt des ausgewählten Drawers inklusive aller belegten Slots."
      />
      <SectionCard description="Alle diesem Drawer zugeordneten Artikel in einer kompakten Inhaltsansicht." icon={PackageOpen} title="Drawer-Inhalt">
        <div className="space-y-3">
          {drawer?.items?.map((item) => (
            <DataRow description={item.manufacturer || "Ohne Hersteller"} key={item.item_id} title={item.item_name} />
          ))}
          {!drawer?.items?.length ? <p className="text-sm text-ink/68">Dieser Drawer ist aktuell leer.</p> : null}
        </div>
      </SectionCard>
    </div>
  );
}
