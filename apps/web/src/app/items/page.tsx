"use client";

import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useItems } from "@/features/items/hooks";

export default function ItemsPage() {
  const { data, isLoading, error } = useItems();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Artikel"
        description="Suche, Bestand und schnelle Navigation auf Detailseiten."
        action={
          <Link className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white" href="/items/new">
            Neuer Artikel
          </Link>
        }
      />
      {isLoading ? <p>Lade Artikel...</p> : null}
      {error ? <p className="text-sm text-red-600">Fehler beim Laden der Artikel.</p> : null}
      {!isLoading && !error && (!data || data.length === 0) ? (
        <EmptyState title="Keine Artikel vorhanden" description="Lege einen Artikel an oder importiere Daten per CSV." />
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((item) => (
          <Link className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" href={`/items/${item.id}`} key={item.id}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">{item.name}</h2>
                <p className="text-sm text-ink/70">{item.manufacturer || "Ohne Hersteller"}</p>
              </div>
              <div className="text-right text-sm">
                <p>Bestand {item.current_stock}</p>
                <p>Verfuegbar {item.available_stock}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
