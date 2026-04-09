import { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  subtitle,
  meta,
  action,
  className
}: {
  title: string;
  description?: string;
  subtitle?: string;
  meta?: string[];
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-5 md:flex-row md:items-start md:justify-between", className)}>
      <div className="space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-accent">MeinLager</p>
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-ink md:text-[2.5rem]">{title}</h1>
          {subtitle ? <p className="text-sm font-medium text-ink/68">{subtitle}</p> : null}
        </div>
        {description ? <p className="max-w-3xl text-sm leading-6 text-ink/64">{description}</p> : null}
        {meta?.length ? (
          <div className="flex flex-wrap gap-2">
            {meta.map((entry) => (
              <Badge className="border border-border bg-surface-strong text-ink/76" key={entry}>
                {entry}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-3 md:justify-end">{action}</div> : null}
    </div>
  );
}
