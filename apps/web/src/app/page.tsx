"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ClipboardList, PackageOpen, ShieldCheck, Warehouse } from "lucide-react";

import { DataRow } from "@/components/ui/data-row";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { useItems } from "@/features/items/hooks";
import { useInventorySessions } from "@/features/inventory/hooks";

export default function HomePage() {
  const { data } = useItems({ limit: 8 });
  const { data: sessions } = useInventorySessions();
  const recent = data?.slice(0, 3) ?? [];
  const lowStock = (data ?? []).filter((item) => item.minimum_stock !== null && item.minimum_stock !== undefined && item.current_stock <= item.minimum_stock);
  const itemsWithMissingAttributes = (data ?? []).filter((item) => (item.missing_required_attributes?.length ?? 0) > 0);
  const openSessions = (sessions ?? []).filter((session) => session.status !== "FINALIZED" && session.status !== "CANCELLED");
  const reservedUnits = (data ?? []).reduce((sum, item) => sum + (item.reserved_stock ?? 0), 0);
  const totalStock = (data ?? []).reduce((sum, item) => sum + (item.current_stock ?? 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        subtitle="Schnellzugriff"
        description="Arbeitsstart für Artikel, Lagerplätze, Inventuren und Datenqualität."
        meta={[`${data?.length ?? 0} Artikel`, `${openSessions.length} offene Inventuren`]}
        action={
          <div className="flex flex-wrap gap-3">
            <Link className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white" href="/items/new">
              Neuer Artikel
            </Link>
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/inventory">
              Inventur starten
            </Link>
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/import">
              CSV importieren
            </Link>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Gesamtzahl der aktuell gepflegten Artikel." icon={PackageOpen} label="Artikel" tone="accent" value={data?.length ?? 0} />
        <StatCard hint="Summierter physischer Bestand aus allen Bestandsbewegungen." icon={Warehouse} label="Bestand" value={totalStock.toFixed(0)} />
        <StatCard hint="Aktuell reservierte Menge, die den verfügbaren Bestand reduziert." icon={ShieldCheck} label="Reservierungen" value={reservedUnits.toFixed(0)} />
        <StatCard hint="Inventuren in Draft oder Review." icon={ClipboardList} label="Offene Inventuren" tone={openSessions.length ? "warning" : "default"} value={openSessions.length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard
          action={
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/items">
              Alle Artikel
            </Link>
          }
          description="Die häufigsten nächsten Schritte direkt von der Startseite."
          icon={ArrowRight}
          title="Quick Actions"
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Link className="rounded-3xl border border-border/80 bg-surface/80 p-4 transition hover:bg-white" href="/items/new">
              <p className="text-sm font-semibold">Artikel erfassen</p>
              <p className="mt-1 text-sm text-ink/68">Kernstammdaten und Lagerplatz sofort anlegen.</p>
            </Link>
            <Link className="rounded-3xl border border-border/80 bg-surface/80 p-4 transition hover:bg-white" href="/storage">
              <p className="text-sm font-semibold">Lagerstruktur pflegen</p>
              <p className="mt-1 text-sm text-ink/68">Locations, Shelves, Drawer und Bins aufbauen.</p>
            </Link>
            <Link className="rounded-3xl border border-border/80 bg-surface/80 p-4 transition hover:bg-white" href="/inventory">
              <p className="text-sm font-semibold">Inventur weiterführen</p>
              <p className="mt-1 text-sm text-ink/68">Sessions öffnen, Rows prüfen und finalisieren.</p>
            </Link>
            <Link className="rounded-3xl border border-border/80 bg-surface/80 p-4 transition hover:bg-white" href="/admin/technical-fields">
              <p className="text-sm font-semibold">Attribut-Sets steuern</p>
              <p className="mt-1 text-sm text-ink/68">Kategorien, Typen und globale Felddefinitionen verwalten.</p>
            </Link>
          </div>
        </SectionCard>
        <SectionCard description="Diese Punkte brauchen als Nächstes Aufmerksamkeit." icon={AlertTriangle} title="Hinweise">
          <div className="space-y-3">
            <DataRow
              action={<StatusPill tone={lowStock.length ? "warning" : "success"}>{lowStock.length ? "Prüfen" : "Stabil"}</StatusPill>}
              description="Artikel mit aktuellem Bestand kleiner oder gleich Mindestbestand."
              meta={`${lowStock.length} Treffer`}
              title="Low Stock"
            />
            <DataRow
              action={<StatusPill tone={itemsWithMissingAttributes.length ? "warning" : "success"}>{itemsWithMissingAttributes.length ? "Offen" : "Komplett"}</StatusPill>}
              description="Artikel mit fehlenden Pflichtattributen aus den wirksamen Attribut-Sets."
              meta={`${itemsWithMissingAttributes.length} Artikel`}
              title="Pflichtattribute"
            />
            <DataRow
              action={<StatusPill tone={openSessions.length ? "accent" : "neutral"}>{openSessions.length ? "Aktiv" : "Keine offenen Sessions"}</StatusPill>}
              description="Sessions, die noch in Draft oder Review stehen."
              meta={`${openSessions.length} Sessions`}
              title="Inventurstatus"
            />
          </div>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <SectionCard
          action={
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/items">
              Artikelliste
            </Link>
          }
          description="Zuletzt gepflegte oder importierte Artikel."
          icon={PackageOpen}
          title="Letzte Artikel"
        >
          {recent.length === 0 ? (
            <EmptyState
              action={
                <Link className="rounded-full border border-border px-4 py-2 text-sm" href="/items/new">
                  Ersten Artikel anlegen
                </Link>
              }
              description="Lege den ersten Artikel an oder importiere eine CSV."
              title="Noch keine Artikel"
            />
          ) : (
            <div className="space-y-3">
              {recent.map((item) => (
                <DataRow
                  action={
                    <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/items/${item.id}`}>
                      Öffnen
                    </Link>
                  }
                  description={item.manufacturer || "Ohne Hersteller"}
                  key={item.id}
                  meta={
                    <div className="flex flex-wrap justify-end gap-2">
                      {(item.minimum_stock ?? 0) > 0 && item.current_stock <= (item.minimum_stock ?? 0) ? <StatusPill tone="warning">Low Stock</StatusPill> : null}
                      {(item.missing_required_attributes?.length ?? 0) > 0 ? <StatusPill tone="warning">Attribute fehlen</StatusPill> : null}
                      <StatusPill tone="neutral">{item.available_stock} verfügbar</StatusPill>
                    </div>
                  }
                  title={item.name}
                />
              ))}
            </div>
          )}
        </SectionCard>
        <SectionCard
          action={
            <Link className="rounded-full border border-border bg-white px-4 py-2 text-sm" href="/inventory">
              Alle Sessions
            </Link>
          }
          description="Offene Sessions und ihr aktueller Zustand."
          icon={ClipboardList}
          title="Inventur-Board"
        >
          {!openSessions.length ? (
            <EmptyState description="Es gibt aktuell keine offenen Inventur-Sessions." title="Inventur ist aufgeräumt" />
          ) : (
            <div className="space-y-3">
              {openSessions.slice(0, 4).map((session) => (
                <DataRow
                  action={<StatusPill tone={session.status === "REVIEW" ? "warning" : "accent"}>{session.status}</StatusPill>}
                  description={`${session.rows.length} Rows in dieser Session.`}
                  key={session.id}
                  meta={
                    <Link className="rounded-full border border-border px-3 py-1 text-sm" href={`/inventory/${session.id}`}>
                      Öffnen
                    </Link>
                  }
                  title={session.name}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
