import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default"
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "accent" | "warning" | "success";
}) {
  return (
    <Card
      className={cn(
        "space-y-3",
        tone === "accent" && "border-accent/30 bg-white",
        tone === "success" && "border-emerald-200 bg-emerald-50/70",
        tone === "warning" && "border-amber-300/70 bg-amber-50/70"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs uppercase tracking-[0.2em] text-ink/60">{label}</p>
        {Icon ? (
          <span className="rounded-2xl bg-accent/10 p-2 text-accentDark">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className="text-3xl font-semibold tracking-tight text-ink">{value}</p>
      {hint ? <p className="text-xs leading-5 text-ink/60">{hint}</p> : null}
    </Card>
  );
}
