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
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accentDark">MeinLager</p>
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold text-ink md:text-4xl">{title}</h1>
          {subtitle ? <p className="text-sm font-medium text-accentDark">{subtitle}</p> : null}
        </div>
        {description ? <p className="max-w-2xl text-sm text-ink/70">{description}</p> : null}
        {meta?.length ? (
          <div className="flex flex-wrap gap-2">
            {meta.map((entry) => (
              <Badge className="bg-white/80" key={entry}>
                {entry}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-3">{action}</div> : null}
    </div>
  );
}
