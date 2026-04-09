import { ReactNode } from "react";
import Link from "next/link";
import { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "accent" | "warning" | "success";
  href?: string;
}) {
  const card = (
    <Card
      className={cn(
        "space-y-5",
        href && "h-full cursor-pointer transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-panel",
        tone === "accent" && "border-accent/25 bg-accent-soft/45",
        tone === "success" && "border-success/30 bg-success-soft/70",
        tone === "warning" && "border-warning/30 bg-warning-soft/70"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ink/55">{label}</p>
        {Icon ? (
          <span className="rounded-xl border border-border bg-surface-strong p-2 text-accent">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className="text-3xl font-bold tracking-tight text-ink md:text-[2rem]">{value}</p>
      {hint ? <p className="text-sm leading-6 text-ink/62">{hint}</p> : null}
    </Card>
  );

  if (!href) {
    return card;
  }

  return (
    <Link aria-label={`${label} anzeigen`} className="block h-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" href={href}>
      {card}
    </Link>
  );
}
