import { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accentDark">MeinLager</p>
        <h1 className="text-3xl font-semibold text-ink">{title}</h1>
        {description ? <p className="max-w-2xl text-sm text-ink/70">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
