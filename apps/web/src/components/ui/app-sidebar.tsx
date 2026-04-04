"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, ClipboardList, FolderKanban, LayoutGrid, PackageOpen, Settings2, Warehouse } from "lucide-react";

import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/items", label: "Artikel", icon: PackageOpen },
  { href: "/storage", label: "Lager", icon: Warehouse },
  { href: "/inventory", label: "Inventur", icon: ClipboardList },
  { href: "/import", label: "Import", icon: FolderKanban },
  { href: "/admin/technical-fields", label: "Admin", icon: Settings2 }
];

export function AppSidebar({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <aside className={cn("flex h-full flex-col gap-6 rounded-[32px] border border-border/85 bg-[#f7f3ee]/90 p-5 shadow-panel", className)}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="rounded-2xl bg-accent px-3 py-3 text-white">
            <Boxes className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-accentDark">MeinLager</p>
            <h1 className="text-lg font-semibold text-ink">Arbeitsbereich</h1>
          </div>
        </div>
        <div className="rounded-[24px] border border-border/80 bg-white/80 p-4">
          <p className="text-sm font-semibold text-ink">Bestand ohne Tabellenwüste</p>
          <p className="mt-1 text-sm leading-6 text-ink/68">
            Direkte Wege zu Artikeln, Lagerplätzen, Inventuren und den Attribut-Sets.
          </p>
        </div>
      </div>
      <nav aria-label="Hauptnavigation" className="space-y-2">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === href : pathname?.startsWith(href);
          return (
            <Link
              className={cn(
                "flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium transition",
                active ? "bg-accent text-white shadow-panel" : "text-ink/74 hover:bg-white/85"
              )}
              href={href}
              key={href}
              onClick={onNavigate}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {label}
              </span>
              {active ? <span className="h-2 w-2 rounded-full bg-white/90" /> : null}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3 rounded-[24px] border border-border/80 bg-white/85 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">Systemstatus</p>
          <StatusPill tone="success">Bereit</StatusPill>
        </div>
        <p className="text-sm leading-6 text-ink/68">
          App-Shell, Workbench-Seiten und Bestandsflows laufen jetzt auf einem gemeinsamen UI-Raster.
        </p>
      </div>
    </aside>
  );
}
