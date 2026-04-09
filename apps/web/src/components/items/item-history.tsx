"use client";

import { History } from "lucide-react";

import { SectionCard } from "@/components/ui/section-card";
import type { ItemHistoryEntry } from "@/features/items/types";

const historyDateFormatter = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short"
});

function formatChangeValue(value: string | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return "Leer";
  }
  return value;
}

function formatOccurredAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : historyDateFormatter.format(date);
}

export function ItemHistory({ entries = [], isLoading = false }: { entries?: ItemHistoryEntry[]; isLoading?: boolean }) {
  const visibleEntries = entries.slice(0, 20);

  return (
    <SectionCard
      className="h-full"
      contentClassName="space-y-3"
      description="Die neuesten artikelbezogenen Vorgänge in zeitlicher Reihenfolge."
      icon={History}
      title="Verlauf"
    >
      {isLoading ? <p className="text-sm text-ink/68">Verlauf wird geladen...</p> : null}
      {!isLoading && !visibleEntries.length ? <p className="text-sm text-ink/68">Noch keine Historie vorhanden.</p> : null}
      {!isLoading && visibleEntries.length
        ? visibleEntries.map((entry) => (
            <div className="rounded-2xl border border-border/70 bg-surface-strong/55 px-4 py-4" key={entry.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-ink">{entry.title}</p>
                  {entry.description ? <p className="mt-1 text-sm text-ink/70">{entry.description}</p> : null}
                </div>
                <div className="text-right text-xs text-ink/52">
                  <p>{formatOccurredAt(entry.occurred_at)}</p>
                  <p>{entry.actor_label || "System"}</p>
                </div>
              </div>
              {entry.changes?.length ? (
                <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
                  {entry.changes.map((change) => (
                    <div className="grid gap-1 text-sm text-ink/72 md:grid-cols-[180px_1fr_1fr]" key={`${entry.id}-${change.field}`}>
                      <p className="font-medium text-ink">{change.label}</p>
                      <p>Vorher: {formatChangeValue(change.before)}</p>
                      <p>Nachher: {formatChangeValue(change.after)}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        : null}
    </SectionCard>
  );
}
