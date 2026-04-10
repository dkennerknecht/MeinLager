"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive, BookMarked, Layers3, Rows3, Settings2, UserCog, Warehouse, BrainCog } from "lucide-react";

import { cn } from "@/lib/utils";

const adminNavItems = [
  { href: "/admin", label: "Übersicht", icon: Settings2 },
  { href: "/admin/storage", label: "Lagerstruktur", icon: Warehouse },
  { href: "/admin/backups", label: "Backup & Restore", icon: Archive },
  { href: "/admin/ai-training", label: "Count-ML Training", icon: BrainCog },
  { href: "/admin/users", label: "Benutzer", icon: UserCog },
  { href: "/admin/technical-fields", label: "Attribut-Sets", icon: Layers3 },
  { href: "/admin/custom-fields", label: "Freie Felder", icon: Rows3 },
  { href: "/admin/catalogs", label: "Kataloge", icon: BookMarked }
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin Navigation" className="flex flex-wrap gap-2">
      {adminNavItems.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname?.startsWith(href);
        return (
          <Link
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition",
              active
                ? "border-accent bg-accent text-[color:var(--app-accent-contrast)]"
                : "border-border bg-surface-strong/90 text-ink/72 hover:border-accent/45 hover:text-ink"
            )}
            href={href}
            key={href}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
