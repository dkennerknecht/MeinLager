"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { AlertTriangle, PackageOpen, Search, SlidersHorizontal } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Toolbar } from "@/components/ui/toolbar";
import { useItems, useMeta } from "@/features/items/hooks";
import { getNamedIcon } from "@/lib/icon-registry";

export default function ItemsPage() {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const deferredSearch = useDeferredValue(search);
  const { data, isLoading, error } = useItems({ q: deferredSearch, category_id: categoryId || undefined, limit: 100 });
  const { data: meta } = useMeta();
  const categoriesById = useMemo(
    () => Object.fromEntries((meta?.categories ?? []).map((category) => [category.id, category])),
    [meta?.categories]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Artikel"
        subtitle="Workbench"
        description="Suche, Bestand, Warnmarker und schnelle Navigation auf Detailseiten."
        meta={[`${data?.length ?? 0} Treffer`]}
        action={
          <Link className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white" href="/items/new">
            Neuer Artikel
          </Link>
        }
      />
      <Toolbar>
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
          <input
            className="w-full rounded-2xl border border-border bg-surface px-11 py-3 text-sm text-ink outline-none"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Artikel oder Hersteller suchen"
            value={search}
          />
        </label>
        <label className="min-w-[220px]">
          <span className="sr-only">Kategorie filtern</span>
          <select
            className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none"
            onChange={(event) => setCategoryId(event.target.value)}
            value={categoryId}
          >
            <option value="">Alle Kategorien</option>
            {(meta?.categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2 text-sm text-ink/65">
          <SlidersHorizontal className="h-4 w-4" />
          {categoryId ? "Gefiltert nach Kategorie" : "Alle Kategorien"}
        </div>
      </Toolbar>
      {isLoading ? <p>Lade Artikel...</p> : null}
      {error ? <p className="text-sm text-red-600">Fehler beim Laden der Artikel.</p> : null}
      {!isLoading && !error && (!data || data.length === 0) ? (
        <EmptyState
          action={
            <Link className="rounded-full border border-border px-4 py-2 text-sm" href="/items/new">
              Artikel anlegen
            </Link>
          }
          title="Keine Artikel vorhanden"
          description="Lege einen Artikel an oder importiere Daten per CSV."
        />
      ) : null}
      {data?.length ? (
        <SectionCard description="Jeder Eintrag zeigt Bestand, Lagerpfad und mögliche Warnungen auf einen Blick." icon={PackageOpen} title="Artikelliste">
          <div className="space-y-3">
            {data.map((item) => {
              const category = item.category_id ? categoriesById[item.category_id] : undefined;
              const Icon = getNamedIcon(category?.icon_name, "Package");
              const storagePath =
                [item.storage?.location?.code || item.storage?.location?.name, item.storage?.shelf?.code, item.storage?.drawer?.code, item.storage?.bin?.code]
                  .filter(Boolean)
                  .join(" / ") || "Kein fester Lagerplatz";
              const lowStock = item.minimum_stock !== null && item.minimum_stock !== undefined && item.current_stock <= item.minimum_stock;

              return (
                <Link href={`/items/${item.id}`} key={item.id}>
                  <DataRow
                    action={
                      <div className="flex flex-wrap justify-end gap-2">
                        {lowStock ? <StatusPill tone="warning">Low Stock</StatusPill> : null}
                        {(item.missing_required_attributes?.length ?? 0) > 0 ? <StatusPill tone="warning">Pflichtattribute fehlen</StatusPill> : null}
                        {item.reserved_stock > 0 ? <StatusPill tone="accent">Reserviert {item.reserved_stock}</StatusPill> : null}
                      </div>
                    }
                    className="transition hover:border-accent/35 hover:bg-white"
                    description={
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <span className="rounded-2xl bg-accent/10 p-2 text-accentDark">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="text-sm text-ink/72">
                            {item.manufacturer || "Ohne Hersteller"} · {category?.name || "Ohne Kategorie"}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-ink/60">
                          <span>Lagerpfad: {storagePath}</span>
                          <span>Einheit: {item.unit}</span>
                          {item.minimum_stock !== null && item.minimum_stock !== undefined ? <span>Minimum: {item.minimum_stock}</span> : null}
                        </div>
                      </div>
                    }
                    meta={
                      <div className="space-y-1 text-right">
                        <p>Bestand {item.current_stock}</p>
                        <p>Verfügbar {item.available_stock}</p>
                      </div>
                    }
                    title={item.name}
                  />
                </Link>
              );
            })}
          </div>
        </SectionCard>
      ) : null}
      {data?.some((item) => (item.missing_required_attributes?.length ?? 0) > 0) ? (
        <div className="flex items-center gap-3 rounded-3xl border border-amber-300/90 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4" />
          Einige Artikel haben noch fehlende Pflichtattribute aus den aktiven Attribut-Sets.
        </div>
      ) : null}
    </div>
  );
}
