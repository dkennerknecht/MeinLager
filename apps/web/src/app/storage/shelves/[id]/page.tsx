"use client";

import { useParams } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { useShelf } from "@/features/storage/hooks";

export default function ShelfPage() {
  const params = useParams<{ id: string }>();
  const { data } = useShelf(params.id);
  const shelf = data as { code?: string; items?: Array<{ item_id: string; item_name: string }> } | undefined;

  return (
    <div className="space-y-6">
      <PageHeader title={`Shelf ${shelf?.code ?? params.id}`} description="Inhalt des ausgewaehlten Shelfs." />
      <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
        <ul className="space-y-2">
          {shelf?.items?.map((item) => <li key={item.item_id}>{item.item_name}</li>)}
        </ul>
      </div>
    </div>
  );
}
