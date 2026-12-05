"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ClipboardList, PackageOpen, ShieldCheck, Warehouse } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { EmptyState } from "@/components/ui/empty-state";
import { useI18n } from "@/components/ui/i18n-provider";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { useSession } from "@/components/ui/session-provider";
import { StatCard } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useItemDashboardSummary } from "@/features/items/hooks";
import type { ItemDashboardSummary } from "@/features/items/types";
import { useInventorySessions } from "@/features/inventory/hooks";
import { getApiUrl } from "@/lib/env";
import { canCreateItems, isAdmin } from "@/lib/roles";

function unitAmounts(
  units: ItemDashboardSummary["stock_by_unit"],
  field: "current_stock" | "reserved_stock",
  formatter: Intl.NumberFormat
) {
  const amounts = units.filter((entry) => entry[field] !== 0);
  if (!amounts.length) return 0;
  return (
    <span className="inline-flex flex-wrap gap-x-3">
      {amounts.map((entry) => (
        <span className="whitespace-nowrap" key={entry.unit}>{formatter.format(entry[field])} {entry.unit}</span>
      ))}
    </span>
  );
}

export default function HomePage() {
  const { t, resolvedLocale } = useI18n();
  const { session } = useSession();
  const itemsQuery = useItemDashboardSummary();
  const inventoryQuery = useInventorySessions();
  const summary = itemsQuery.isError ? undefined : itemsQuery.data;
  const sessions = inventoryQuery.isError ? undefined : inventoryQuery.data;
  const canWriteItems = canCreateItems(session);
  const canAccessAdmin = isAdmin(session);
  const openSessions = sessions?.filter((entry) => entry.status === "DRAFT" || entry.status === "REVIEW");
  const itemState = itemsQuery.isError ? "Nicht verfügbar" : "Lädt …";
  const inventoryState = inventoryQuery.isError ? "Nicht verfügbar" : "Lädt …";
  const numberFormat = new Intl.NumberFormat(resolvedLocale, { maximumFractionDigits: 3 });

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("home.title")}
        subtitle={t("home.subtitle")}
        description={t("home.description")}
        meta={[...(summary ? [`${summary.item_count} Artikel`] : []), ...(openSessions ? [`${openSessions.length} offene Inventuren`] : [])]}
        action={
          <div className="flex flex-wrap gap-3">
            {canWriteItems ? (
              <Link className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink/82" href="/items/new">
                {t("home.newItem")}
              </Link>
            ) : null}
            <Link className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink/82" href="/inventory">
              {t("home.startInventory")}
            </Link>
            <Link className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink/82" href="/import">
              {t("home.importCsv")}
            </Link>
          </div>
        }
      />
      {itemsQuery.isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <p role="alert">Die Artikelübersicht konnte nicht geladen werden.</p>
          <button className="underline" onClick={() => void itemsQuery.refetch()} type="button">Artikelübersicht erneut laden</button>
        </div>
      ) : null}
      {inventoryQuery.isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <p role="alert">Die Inventuren konnten nicht geladen werden.</p>
          <button className="underline" onClick={() => void inventoryQuery.refetch()} type="button">Inventuren erneut laden</button>
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard href="/items" hint="Gesamtzahl der aktuell gepflegten Artikel." icon={PackageOpen} label={t("home.items")} tone="accent" value={summary?.item_count ?? itemState} />
        <StatCard href="/items" hint="Physischer Bestand aus allen Bestandsbewegungen, je Einheit." icon={Warehouse} label={t("home.stock")} value={summary ? unitAmounts(summary.stock_by_unit, "current_stock", numberFormat) : itemState} />
        <StatCard href="/items?filter=reserved" hint="Aktuell reservierte Menge je Einheit." icon={ShieldCheck} label={t("home.reservations")} value={summary ? unitAmounts(summary.stock_by_unit, "reserved_stock", numberFormat) : itemState} />
        <StatCard href="/inventory" hint="Inventuren in Draft oder Review." icon={ClipboardList} label={t("home.openInventories")} tone={openSessions?.length ? "warning" : "default"} value={openSessions?.length ?? inventoryState} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard
          action={
            <Link className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium" href="/items">
              Alle Artikel
            </Link>
          }
          description="Die häufigsten nächsten Schritte direkt von der Startseite."
          icon={ArrowRight}
          title={t("home.quickActions")}
        >
          <div className="grid gap-3 md:grid-cols-2">
            {canWriteItems ? (
              <Link className="rounded-xl border border-border bg-surface-strong p-4 transition hover:border-accent/25 hover:bg-surface" href="/items/new">
                <p className="text-sm font-semibold">Artikel erfassen</p>
                <p className="mt-1 text-sm text-ink/68">Kernstammdaten und Lagerplatz sofort anlegen.</p>
              </Link>
            ) : null}
            <Link className="rounded-xl border border-border bg-surface-strong p-4 transition hover:border-accent/25 hover:bg-surface" href="/storage">
              <p className="text-sm font-semibold">Lagerstruktur pflegen</p>
              <p className="mt-1 text-sm text-ink/68">Lagerorte, Regale, Schubladen und Fächer aufbauen.</p>
            </Link>
            <Link className="rounded-xl border border-border bg-surface-strong p-4 transition hover:border-accent/25 hover:bg-surface" href="/inventory">
              <p className="text-sm font-semibold">Inventur weiterführen</p>
              <p className="mt-1 text-sm text-ink/68">Inventuren öffnen, Zeilen prüfen und finalisieren.</p>
            </Link>
            {canAccessAdmin ? (
              <Link className="rounded-xl border border-border bg-surface-strong p-4 transition hover:border-accent/25 hover:bg-surface" href="/admin/technical-fields">
                <p className="text-sm font-semibold">Attribut-Sets steuern</p>
                <p className="mt-1 text-sm text-ink/68">Kategorien, Typen und globale Felddefinitionen verwalten.</p>
              </Link>
            ) : null}
          </div>
        </SectionCard>
        <SectionCard description="Diese Punkte brauchen als Nächstes Aufmerksamkeit." icon={AlertTriangle} title={t("home.hints")}>
          <div className="space-y-3">
            <Link
              className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href="/items?filter=low-stock"
            >
              <DataRow
                action={summary ? <StatusPill tone={summary.low_stock_count ? "warning" : "success"}>{summary.low_stock_count ? "Prüfen" : "Stabil"}</StatusPill> : null}
                description="Artikel mit aktuellem Bestand kleiner oder gleich Mindestbestand."
                interactive
                meta={summary ? `${summary.low_stock_count} Treffer` : itemState}
                title={t("home.lowStock")}
              />
            </Link>
            <Link
              className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href="/items?filter=missing-attributes"
            >
              <DataRow
                action={summary ? <StatusPill tone={summary.missing_attributes_count ? "warning" : "success"}>{summary.missing_attributes_count ? "Offen" : "Komplett"}</StatusPill> : null}
                description="Artikel mit fehlenden Pflichtattributen aus den wirksamen Attribut-Sets."
                interactive
                meta={summary ? `${summary.missing_attributes_count} Artikel` : itemState}
                title={t("home.requiredAttributes")}
              />
            </Link>
            <Link
              className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href="/inventory"
            >
              <DataRow
                action={openSessions ? <StatusPill tone={openSessions.length ? "accent" : "neutral"}>{openSessions.length ? "Aktiv" : "Keine offenen Inventuren"}</StatusPill> : null}
                description="Inventuren, die noch im Entwurf oder in Prüfung stehen."
                interactive
                meta={openSessions ? `${openSessions.length} Inventuren` : inventoryState}
                title={t("home.inventoryStatus")}
              />
            </Link>
          </div>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <SectionCard
          action={
            <Link className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium" href="/items">
              Artikelliste
            </Link>
          }
          description="Zuletzt gepflegte oder importierte Artikel."
          icon={PackageOpen}
          title={t("home.recentItems")}
        >
          {!summary ? (
            <p className="text-sm text-ink/68" role={itemsQuery.isError ? undefined : "status"}>{itemsQuery.isError ? "Artikel nicht verfügbar." : "Lade Artikelübersicht …"}</p>
          ) : summary.recent_items.length === 0 ? (
            <EmptyState
              action={
                canWriteItems ? (
                  <Link className="rounded-xl border border-border px-4 py-2 text-sm font-medium" href="/items/new">
                    {t("home.firstItem")}
                  </Link>
                ) : null
              }
              description="Lege den ersten Artikel an oder importiere eine CSV."
              title={t("home.noItems")}
            />
          ) : (
            <div className="space-y-3">
              {summary.recent_items.map((item) => (
                <Link
                  className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  href={`/items/${item.id}`}
                  key={item.id}
                >
                  <DataRow
                    description={item.manufacturer || "Ohne Hersteller"}
                    interactive
                    meta={
                      <div className="flex flex-wrap justify-end gap-2">
                        {item.minimum_stock != null && item.current_stock <= item.minimum_stock ? <StatusPill tone="warning">Low Stock</StatusPill> : null}
                        {(item.missing_required_attributes?.length ?? 0) > 0 ? <StatusPill tone="warning">Attribute fehlen</StatusPill> : null}
                        <StatusPill tone="neutral">{item.available_stock} {t("home.available")}</StatusPill>
                      </div>
                    }
                    title={
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface">
                          {item.title_image_url ? (
                            <img alt={item.name} className="h-full w-full object-cover" src={getApiUrl(item.title_image_url)} />
                          ) : (
                            <PackageOpen className="h-5 w-5 text-accent" />
                          )}
                        </div>
                        <span className="min-w-0 truncate">{item.name}</span>
                      </div>
                    }
                  />
                </Link>
              ))}
            </div>
          )}
        </SectionCard>
        <SectionCard
          action={
            <Link className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium" href="/inventory">
              Alle Inventuren
            </Link>
          }
          description="Offene Inventuren und ihr aktueller Zustand."
          icon={ClipboardList}
          title={t("home.inventoryBoard")}
        >
          {!openSessions ? (
            <p className="text-sm text-ink/68" role={inventoryQuery.isError ? undefined : "status"}>{inventoryQuery.isError ? "Inventuren nicht verfügbar." : "Lade Inventuren …"}</p>
          ) : !openSessions.length ? (
            <EmptyState description="Es gibt aktuell keine offenen Inventuren." title={t("home.inventoryClean")} />
          ) : (
            <div className="space-y-3">
              {openSessions.slice(0, 4).map((session) => (
                <Link
                  className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  href={`/inventory/${session.id}`}
                  key={session.id}
                >
                  <DataRow
                    action={<StatusPill tone={session.status === "REVIEW" ? "warning" : "accent"}>{session.status}</StatusPill>}
                    description={`${session.rows.length} Zeilen in dieser Inventur.`}
                    interactive
                    meta={`${session.rows.filter((row) => row.status === "COUNTED" || row.status === "REVIEWED").length} geprüft`}
                    title={session.name}
                  />
                </Link>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
