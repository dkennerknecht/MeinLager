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
import { useItems } from "@/features/items/hooks";
import { useInventorySessions } from "@/features/inventory/hooks";
import { getApiUrl } from "@/lib/env";
import { canCreateItems, isAdmin } from "@/lib/roles";

export default function HomePage() {
  const { t } = useI18n();
  const { session } = useSession();
  const { data } = useItems({ limit: 8 });
  const { data: sessions } = useInventorySessions();
  const canWriteItems = canCreateItems(session);
  const canAccessAdmin = isAdmin(session);
  const recent = data?.slice(0, 3) ?? [];
  const lowStock = (data ?? []).filter((item) => item.minimum_stock !== null && item.minimum_stock !== undefined && item.current_stock <= item.minimum_stock);
  const itemsWithMissingAttributes = (data ?? []).filter((item) => (item.missing_required_attributes?.length ?? 0) > 0);
  const openSessions = (sessions ?? []).filter((session) => session.status !== "FINALIZED" && session.status !== "CANCELLED");
  const reservedUnits = (data ?? []).reduce((sum, item) => sum + (item.reserved_stock ?? 0), 0);
  const totalStock = (data ?? []).reduce((sum, item) => sum + (item.current_stock ?? 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("home.title")}
        subtitle={t("home.subtitle")}
        description={t("home.description")}
        meta={[`${data?.length ?? 0} Artikel`, `${openSessions.length} offene Inventuren`]}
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
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard href="/items" hint="Gesamtzahl der aktuell gepflegten Artikel." icon={PackageOpen} label={t("home.items")} tone="accent" value={data?.length ?? 0} />
        <StatCard href="/items" hint="Summierter physischer Bestand aus allen Bestandsbewegungen." icon={Warehouse} label={t("home.stock")} value={totalStock.toFixed(0)} />
        <StatCard href="/items?filter=reserved" hint="Aktuell reservierte Menge, die den verfügbaren Bestand reduziert." icon={ShieldCheck} label={t("home.reservations")} value={reservedUnits.toFixed(0)} />
        <StatCard href="/inventory" hint="Inventuren in Draft oder Review." icon={ClipboardList} label={t("home.openInventories")} tone={openSessions.length ? "warning" : "default"} value={openSessions.length} />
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
                action={<StatusPill tone={lowStock.length ? "warning" : "success"}>{lowStock.length ? "Prüfen" : "Stabil"}</StatusPill>}
                description="Artikel mit aktuellem Bestand kleiner oder gleich Mindestbestand."
                interactive
                meta={`${lowStock.length} Treffer`}
                title={t("home.lowStock")}
              />
            </Link>
            <Link
              className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href="/items?filter=missing-attributes"
            >
              <DataRow
                action={<StatusPill tone={itemsWithMissingAttributes.length ? "warning" : "success"}>{itemsWithMissingAttributes.length ? "Offen" : "Komplett"}</StatusPill>}
                description="Artikel mit fehlenden Pflichtattributen aus den wirksamen Attribut-Sets."
                interactive
                meta={`${itemsWithMissingAttributes.length} Artikel`}
                title={t("home.requiredAttributes")}
              />
            </Link>
            <Link
              className="block rounded-xl transition hover:ring-2 hover:ring-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              href="/inventory"
            >
              <DataRow
                action={<StatusPill tone={openSessions.length ? "accent" : "neutral"}>{openSessions.length ? "Aktiv" : "Keine offenen Inventuren"}</StatusPill>}
                description="Inventuren, die noch im Entwurf oder in Prüfung stehen."
                interactive
                meta={`${openSessions.length} Inventuren`}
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
          {recent.length === 0 ? (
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
              {recent.map((item) => (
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
                        {(item.minimum_stock ?? 0) > 0 && item.current_stock <= (item.minimum_stock ?? 0) ? <StatusPill tone="warning">Low Stock</StatusPill> : null}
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
          {!openSessions.length ? (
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
