import { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DataRow({
  title,
  description,
  meta,
  action,
  className,
  onClick,
  interactive = false
}: {
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
  onClick?: () => void;
  interactive?: boolean;
}) {
  const isInteractive = interactive || Boolean(onClick);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-surface-strong p-4 transition md:flex-row md:items-start md:justify-between",
        isInteractive
          ? "interactive-row border-accent/30 bg-accent-soft/15"
          : "hover:border-accent/25",
        className
      )}
      onClick={onClick}
    >
      <div className="space-y-1">
        <div className="text-base font-semibold text-ink">{title}</div>
        {description ? <div className="text-sm leading-6 text-ink/64">{description}</div> : null}
      </div>
      <div className="flex flex-col items-start gap-3 md:items-end">
        {meta ? <div className="text-sm text-ink/75">{meta}</div> : null}
        {action}
      </div>
    </div>
  );
}
