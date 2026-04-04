import { ReactNode } from "react";

export function InfoList({ children }: { children: ReactNode }) {
  return <dl className="grid gap-3 sm:grid-cols-2">{children}</dl>;
}

export function InfoListItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-surface/75 px-4 py-3">
      <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/55">{label}</dt>
      <dd className="mt-2 text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}
