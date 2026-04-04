import { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DataRow({
  title,
  description,
  meta,
  action,
  className
}: {
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-3xl border border-border/85 bg-white/80 p-4 md:flex-row md:items-start md:justify-between", className)}>
      <div className="space-y-1">
        <div className="text-base font-semibold text-ink">{title}</div>
        {description ? <div className="text-sm text-ink/68">{description}</div> : null}
      </div>
      <div className="flex flex-col items-start gap-3 md:items-end">
        {meta ? <div className="text-sm text-ink/75">{meta}</div> : null}
        {action}
      </div>
    </div>
  );
}
