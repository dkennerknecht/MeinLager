"use client";

import { Menu, Search, Warehouse } from "lucide-react";

export function TopNav({ onOpenMenu }: { onOpenMenu?: () => void }) {
  return (
    <header className="sticky top-0 z-30 mb-4 flex items-center justify-between rounded-[28px] border border-border/85 bg-white/88 px-4 py-3 shadow-panel backdrop-blur md:hidden">
      <div className="flex items-center gap-3">
        <span className="rounded-2xl bg-accent/10 p-2 text-accentDark">
          <Warehouse className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accentDark">MeinLager</p>
          <p className="text-sm font-medium text-ink/75">Werkstattbestand und Inventur</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-border bg-surface p-2 text-ink/60">
          <Search className="h-4 w-4" />
        </span>
        <button
          aria-label="Navigation öffnen"
          className="rounded-full border border-border bg-surface p-2 text-ink"
          onClick={onOpenMenu}
          type="button"
        >
          <Menu className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
