"use client";

import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useItems } from "@/features/items/hooks";

export default function HomePage() {
  const { data } = useItems();
  const recent = data?.slice(0, 3) ?? [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description="Schnellzugriff auf Artikel, Inventuren, Lagerorte und Admin-Funktionen."
        action={
          <div className="flex gap-3">
            <Link className="rounded-full border border-border px-4 py-2 text-sm" href="/items">
              Artikel
            </Link>
            <Link className="rounded-full border border-border px-4 py-2 text-sm" href="/inventory">
              Inventur
            </Link>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Artikel" value={data?.length ?? 0} />
        <StatCard label="Quick Link" value="Storage" hint="Direkter Zugriff auf Shelf- und Drawer-Inhalte" />
        <StatCard label="Low Stock" value="Vorbereitet" hint="Minimum-Bestand ist im Modell vorgesehen" />
      </div>
      {recent.length === 0 ? (
        <EmptyState title="Noch keine Artikel" description="Lege den ersten Artikel an oder importiere eine CSV." />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {recent.map((item) => (
            <Link className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" href={`/items/${item.id}`} key={item.id}>
              <p className="text-xs uppercase tracking-[0.18em] text-accentDark">{item.unit}</p>
              <h2 className="mt-2 text-xl font-semibold">{item.name}</h2>
              <p className="mt-1 text-sm text-ink/70">{item.manufacturer || "Ohne Hersteller"}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
