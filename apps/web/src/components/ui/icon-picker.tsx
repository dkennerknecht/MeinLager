"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { getNamedIcon, iconOptions } from "@/lib/icon-registry";
import { cn } from "@/lib/utils";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";

export function IconPicker({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = useState("");

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return iconOptions;
    }
    return iconOptions.filter((option) => {
      const haystack = [option.name, option.label, ...option.keywords].join(" ").toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [query]);

  const SelectedIcon = getNamedIcon(value, "Package");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface-strong/80 px-4 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink/55">{label}</p>
          <p className="mt-1 text-sm font-medium text-ink">{iconOptions.find((option) => option.name === value)?.label ?? value}</p>
        </div>
        <span className="rounded-2xl border border-border/70 bg-surface p-3 text-accent-strong">
          <SelectedIcon className="h-5 w-5" />
        </span>
      </div>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
        <input
          className={cn(inputClassName, "pl-10")}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Icon suchen"
          value={query}
        />
      </label>

      <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto rounded-2xl border border-border/80 bg-surface/70 p-2">
        {filteredOptions.map((option) => {
          const Icon = getNamedIcon(option.name, "Package");
          const active = option.name === value;
          return (
            <button
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition",
                active
                  ? "border-accent bg-accent text-[color:var(--app-accent-contrast)]"
                  : "border-border/70 bg-surface-strong/85 text-ink hover:border-accent/45"
              )}
              key={option.name}
              onClick={() => onChange(option.name)}
              type="button"
            >
              <span className={cn("rounded-xl p-2", active ? "bg-white/15" : "bg-surface")}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{option.label}</span>
                <span className={cn("block truncate text-xs", active ? "text-white/80" : "text-ink/55")}>{option.name}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
