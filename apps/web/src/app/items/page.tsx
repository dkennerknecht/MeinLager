"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, PackageOpen, Pencil, Search, SlidersHorizontal, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataRow } from "@/components/ui/data-row";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { useSession } from "@/components/ui/session-provider";
import { StatusPill } from "@/components/ui/status-pill";
import { Toolbar } from "@/components/ui/toolbar";
import { bulkDeleteItems, bulkUpdateItems } from "@/features/items/api";
import { useItems, useMeta } from "@/features/items/hooks";
import { getNamedIcon } from "@/lib/icon-registry";
import { getApiUrl } from "@/lib/env";
import { canCreateItems, isAdmin } from "@/lib/roles";

export default function ItemsPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session } = useSession();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bulkManufacturer, setBulkManufacturer] = useState("");
  const [bulkCategoryId, setBulkCategoryId] = useState("");
  const [bulkItemTypeId, setBulkItemTypeId] = useState("");
  const [bulkUnit, setBulkUnit] = useState("");
  const [bulkMinimumStock, setBulkMinimumStock] = useState("");
  const deferredSearch = useDeferredValue(search);
  const { data, isLoading, error } = useItems({ q: deferredSearch, category_id: categoryId || undefined, limit: 100 });
  const { data: meta } = useMeta();
  const canWriteItems = canCreateItems(session);
  const canDelete = isAdmin(session);
  const quickFilter = searchParams.get("filter") ?? "";
  const quickFilterLabel =
    quickFilter === "low-stock"
      ? "Low Stock"
      : quickFilter === "missing-attributes"
        ? "Pflichtattribute fehlen"
        : quickFilter === "reserved"
          ? "Reserviert"
          : quickFilter === "incoming"
            ? "Eingehend"
            : "";
  const categoriesById = useMemo(
    () => Object.fromEntries((meta?.categories ?? []).map((category) => [category.id, category])),
    [meta?.categories]
  );
  const itemTypesById = useMemo(
    () => Object.fromEntries((meta?.item_types ?? []).map((itemType) => [itemType.id, itemType])),
    [meta?.item_types]
  );
  const visibleItems = useMemo(() => {
    const items = data ?? [];
    if (quickFilter === "low-stock") {
      return items.filter((item) => item.minimum_stock !== null && item.minimum_stock !== undefined && item.current_stock <= item.minimum_stock);
    }
    if (quickFilter === "missing-attributes") {
      return items.filter((item) => (item.missing_required_attributes?.length ?? 0) > 0);
    }
    if (quickFilter === "reserved") {
      return items.filter((item) => item.reserved_stock > 0);
    }
    if (quickFilter === "incoming") {
      return items.filter((item) => item.status === "INCOMING");
    }
    return items;
  }, [data, quickFilter]);
  const allVisibleSelected = visibleItems.length ? visibleItems.every((item) => selectedIds.includes(item.id)) : false;

  const refreshItems = async () => {
    await queryClient.invalidateQueries({ queryKey: ["items"] });
  };

  const bulkUpdateMutation = useMutation({
    mutationFn: (payload: { item_ids: string[]; manufacturer?: string; category_id?: string; item_type_id?: string; unit?: string; minimum_stock?: number }) =>
      bulkUpdateItems(payload),
    onSuccess: async (_, variables) => {
      setStatusMessage(`${variables.item_ids.length} Artikel aktualisiert.`);
      setErrorMessage(null);
      setShowBulkEdit(false);
      await refreshItems();
    },
    onError: (mutationError: Error) => setErrorMessage(mutationError.message)
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (itemIds: string[]) => bulkDeleteItems(itemIds),
    onSuccess: async (payload) => {
      setStatusMessage(`${payload.count} Artikel gelöscht.`);
      setErrorMessage(null);
      setSelectedIds([]);
      setShowBulkEdit(false);
      await refreshItems();
    },
    onError: (mutationError: Error) => setErrorMessage(mutationError.message)
  });

  const toggleSelection = (itemId: string) => {
    setSelectedIds((current) => (current.includes(itemId) ? current.filter((entry) => entry !== itemId) : [...current, itemId]));
  };

  const toggleSelectAllVisible = () => {
    if (!visibleItems.length) {
      return;
    }
    setSelectedIds((current) =>
      allVisibleSelected
        ? current.filter((entry) => !visibleItems.some((item) => item.id === entry))
        : Array.from(new Set([...current, ...visibleItems.map((item) => item.id)]))
    );
  };

  const handleBulkUpdate = () => {
    if (!selectedIds.length) {
      return;
    }
    const payload: {
      item_ids: string[];
      manufacturer?: string;
      category_id?: string;
      item_type_id?: string;
      unit?: string;
      minimum_stock?: number;
    } = { item_ids: selectedIds };
    if (bulkManufacturer.trim()) {
      payload.manufacturer = bulkManufacturer.trim();
    }
    if (bulkCategoryId) {
      payload.category_id = bulkCategoryId;
    }
    if (bulkItemTypeId) {
      payload.item_type_id = bulkItemTypeId;
    }
    if (bulkUnit) {
      payload.unit = bulkUnit;
    }
    if (bulkMinimumStock.trim()) {
      payload.minimum_stock = Number(bulkMinimumStock);
    }
    if (Object.keys(payload).length === 1) {
      setErrorMessage("Keine Felder für die Sammeländerung gesetzt.");
      return;
    }
    bulkUpdateMutation.mutate(payload);
  };

  const handleBulkDelete = () => {
    if (!selectedIds.length) {
      return;
    }
    if (!window.confirm(`${selectedIds.length} Artikel wirklich löschen?`)) {
      return;
    }
    bulkDeleteMutation.mutate(selectedIds);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Artikel"
        subtitle="Workbench"
        description="Suche, Bestand, Warnmarker und schnelle Navigation auf Detailseiten."
        meta={[`${visibleItems.length} Treffer`, ...(quickFilterLabel ? [`Filter ${quickFilterLabel}`] : [])]}
        action={canWriteItems ? (
          <Link className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm" href="/items/new">
            Neuer Artikel
          </Link>
        ) : null}
      />
      {statusMessage ? <p className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <Toolbar>
        {canWriteItems ? (
          <label className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink">
            <input checked={allVisibleSelected} onChange={toggleSelectAllVisible} type="checkbox" />
            Alle sichtbaren auswählen
          </label>
        ) : null}
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
          <input
            className="w-full rounded-xl border border-border bg-surface px-11 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Artikel oder Hersteller suchen"
            value={search}
          />
        </label>
        <label className="min-w-[220px]">
          <span className="sr-only">Kategorie filtern</span>
          <select
            className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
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
        {quickFilterLabel ? (
          <Link className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-ink transition hover:border-accent/45 hover:text-accent" href="/items">
            Filter zurücksetzen: {quickFilterLabel}
          </Link>
        ) : null}
        {canWriteItems && selectedIds.length ? (
          <div className="flex flex-wrap items-center gap-2 md:ml-auto">
            <StatusPill tone="accent">{selectedIds.length} ausgewählt</StatusPill>
            <Button className="bg-surface-strong text-ink hover:bg-surface" onClick={() => setShowBulkEdit((current) => !current)} type="button">
              <Pencil className="h-4 w-4" />
              Sammeländerung
            </Button>
            {canDelete ? (
              <Button className="bg-danger text-white hover:bg-danger/90" onClick={handleBulkDelete} type="button">
                <Trash2 className="h-4 w-4" />
                Löschen
              </Button>
            ) : null}
          </div>
        ) : null}
      </Toolbar>
      {canWriteItems && showBulkEdit && selectedIds.length ? (
        <SectionCard icon={Pencil} title="Sammeländerung">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <label className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Hersteller</span>
              <input className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong" onChange={(event) => setBulkManufacturer(event.target.value)} value={bulkManufacturer} />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Kategorie</span>
              <select className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong" onChange={(event) => setBulkCategoryId(event.target.value)} value={bulkCategoryId}>
                <option value="">Unverändert</option>
                {(meta?.categories ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Typ</span>
              <select className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong" onChange={(event) => setBulkItemTypeId(event.target.value)} value={bulkItemTypeId}>
                <option value="">Unverändert</option>
                {(meta?.item_types ?? []).map((itemType) => (
                  <option key={itemType.id} value={itemType.id}>
                    {itemType.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Einheit</span>
              <select className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong" onChange={(event) => setBulkUnit(event.target.value)} value={bulkUnit}>
                <option value="">Unverändert</option>
                {(meta?.units ?? []).map((unit) => (
                  <option key={unit.canonical_value || unit.value} value={unit.canonical_value || unit.value}>
                    {unit.canonical_value || unit.value}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.18em] text-ink/48">Mindestbestand</span>
              <input className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong" inputMode="decimal" onChange={(event) => setBulkMinimumStock(event.target.value)} placeholder="Unverändert" value={bulkMinimumStock} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={bulkUpdateMutation.isPending} onClick={handleBulkUpdate} type="button">
              Sammeländerung anwenden
            </Button>
            <Button
              className="bg-surface-strong text-ink hover:bg-surface"
              onClick={() => {
                setShowBulkEdit(false);
                setBulkManufacturer("");
                setBulkCategoryId("");
                setBulkItemTypeId("");
                setBulkUnit("");
                setBulkMinimumStock("");
              }}
              type="button"
            >
              Abbrechen
            </Button>
          </div>
        </SectionCard>
      ) : null}
      {isLoading ? <p>Lade Artikel...</p> : null}
      {error ? <p className="text-sm text-danger">Fehler beim Laden der Artikel.</p> : null}
      {!isLoading && !error && (!visibleItems.length) ? (
        <EmptyState
          action={
            canWriteItems ? (
              <Link className="rounded-full border border-border px-4 py-2 text-sm" href="/items/new">
                Artikel anlegen
              </Link>
            ) : null
          }
          title={quickFilterLabel ? "Keine passenden Artikel" : "Keine Artikel vorhanden"}
          description={quickFilterLabel ? "Der aktive Filter hat aktuell keine Treffer." : "Lege einen Artikel an oder importiere Daten per CSV."}
        />
      ) : null}
      {visibleItems.length ? (
        <SectionCard description="Jeder Eintrag zeigt Bestand, Lagerpfad und mögliche Warnungen auf einen Blick." icon={PackageOpen} title="Artikelliste">
          <div className="space-y-3">
            {visibleItems.map((item) => {
              const category = item.category_id ? categoriesById[item.category_id] : undefined;
              const itemType = item.item_type_id ? itemTypesById[item.item_type_id] : undefined;
              const Icon = getNamedIcon(category?.icon_name, "Package");
              const storagePath =
                [item.storage?.location?.code || item.storage?.location?.name, item.storage?.shelf?.code, item.storage?.drawer?.code, item.storage?.bin?.code]
                  .filter(Boolean)
                  .join(" / ") || "Kein fester Lagerplatz";
              const lowStock = item.minimum_stock !== null && item.minimum_stock !== undefined && item.current_stock <= item.minimum_stock;

              return (
                <div key={item.id}>
                  <DataRow
                    action={
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {lowStock ? <StatusPill tone="warning">Low Stock</StatusPill> : null}
                        {(item.missing_required_attributes?.length ?? 0) > 0 ? <StatusPill tone="warning">Pflichtattribute fehlen</StatusPill> : null}
                        {item.reserved_stock > 0 ? <StatusPill tone="accent">Reserviert {item.reserved_stock}</StatusPill> : null}
                        {item.status === "INCOMING" ? <StatusPill tone="neutral">Eingehend</StatusPill> : null}
                      </div>
                    }
                    description={
                      <div className="flex flex-wrap gap-2 pl-20 text-xs text-ink/60">
                        <span>Lagerpfad: {storagePath}</span>
                        <span>Einheit: {item.unit}</span>
                        {item.minimum_stock !== null && item.minimum_stock !== undefined ? <span>Minimum: {item.minimum_stock}</span> : null}
                      </div>
                    }
                    meta={
                      <div className="space-y-1 text-right">
                        <p>Bestand {item.current_stock}</p>
                        <p>Verfügbar {item.available_stock}</p>
                      </div>
                    }
                    onClick={() => router.push(`/items/${item.id}`)}
                    title={
                      <div className="flex items-center gap-4">
                        {canWriteItems ? (
                          <label className="flex h-16 items-center" onClick={(event) => event.stopPropagation()}>
                            <input checked={selectedIds.includes(item.id)} onChange={() => toggleSelection(item.id)} type="checkbox" />
                          </label>
                        ) : null}
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface">
                          {item.title_image_url ? (
                            <img
                              alt={item.name}
                              className="h-full w-full object-cover"
                              src={getApiUrl(item.title_image_url)}
                            />
                          ) : (
                            <span className="rounded-2xl bg-accent-soft p-2 text-accent-strong">
                              <Icon className="h-5 w-5" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-base font-semibold text-ink">{item.name}</div>
                          <div className="mt-1 text-sm text-ink/72">
                            {item.manufacturer || "Ohne Hersteller"} · {category?.name || "Ohne Kategorie"}
                          </div>
                          <div className="mt-1 text-xs text-ink/56">{itemType?.name || "Ohne Typ"}</div>
                        </div>
                      </div>
                    }
                  />
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}
      {visibleItems.some((item) => (item.missing_required_attributes?.length ?? 0) > 0) ? (
        <div className="flex items-center gap-3 rounded-xl border border-warning/35 bg-warning-soft px-4 py-3 text-sm text-warning shadow-sm">
          <AlertTriangle className="h-4 w-4" />
          Einige Artikel haben noch fehlende Pflichtattribute aus den aktiven Attribut-Sets.
        </div>
      ) : null}
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
