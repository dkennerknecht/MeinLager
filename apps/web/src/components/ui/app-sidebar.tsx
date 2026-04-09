"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, ChevronRight, ClipboardList, FolderKanban, LayoutGrid, PackageOpen, Settings2, Warehouse } from "lucide-react";

import { useI18n } from "@/components/ui/i18n-provider";
import { useSession } from "@/components/ui/session-provider";
import type { TranslationKey } from "@/lib/i18n";
import { isAdmin } from "@/lib/roles";
import { cn } from "@/lib/utils";

const navItems: Array<{ href: string; labelKey: TranslationKey; icon: typeof LayoutGrid }> = [
  { href: "/", labelKey: "shell.dashboard", icon: LayoutGrid },
  { href: "/items", labelKey: "shell.items", icon: PackageOpen },
  { href: "/storage", labelKey: "shell.storage", icon: Warehouse },
  { href: "/inventory", labelKey: "shell.inventory", icon: ClipboardList },
  { href: "/import", labelKey: "shell.import", icon: FolderKanban },
  { href: "/admin", labelKey: "shell.admin", icon: Settings2 }
];

export function AppSidebar({
  className,
  onNavigate,
  collapsed = false
}: {
  className?: string;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { session } = useSession();
  const visibleNavItems = isAdmin(session) ? navItems : navItems.filter((item) => item.href !== "/admin");

  return (
    <aside className={cn("flex h-full flex-col gap-6 rounded-[26px] border border-border bg-surface p-5 shadow-panel", className)}>
      <div className="space-y-5">
        <div className={cn("flex items-center gap-3 border-b border-border pb-5", collapsed && "justify-center")}>
          <span className="rounded-xl bg-accent p-3 text-[color:var(--app-accent-contrast)] shadow-sm">
            <Boxes className="h-5 w-5" />
          </span>
          {!collapsed ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-accent">MeinLager</p>
              <h1 className="text-lg font-semibold text-ink">{t("shell.workspace")}</h1>
            </div>
          ) : null}
        </div>
      </div>
      <div className="space-y-3">
        {!collapsed ? <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/42">Menü</p> : null}
        <nav aria-label="Hauptnavigation" className="space-y-1.5">
          {visibleNavItems.map(({ href, labelKey, icon: Icon }) => {
            const active = href === "/" ? pathname === href : pathname?.startsWith(href);
            const label = t(labelKey);
            return (
              <Link
                className={cn(
                  "flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition",
                  active
                    ? "bg-accent-soft text-accent-strong shadow-sm ring-1 ring-accent/20"
                    : "text-ink/72 hover:bg-surface-strong hover:text-ink",
                  collapsed && "justify-center px-0"
                )}
                href={href}
                key={href}
                onClick={onNavigate}
                title={collapsed ? label : undefined}
              >
                <span className={cn("flex items-center gap-3", collapsed && "justify-center")}>
                  <span
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg transition",
                      active ? "bg-accent text-[color:var(--app-accent-contrast)]" : "text-ink/58"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {!collapsed ? label : null}
                </span>
                {!collapsed && active ? <ChevronRight className="h-4 w-4" /> : null}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
