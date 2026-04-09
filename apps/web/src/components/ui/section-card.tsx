import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
  contentClassName
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card className={cn("space-y-5", className)}>
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-start gap-3">
          {Icon ? (
            <span className="rounded-xl border border-border bg-surface-strong p-2 text-accent">
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          <div>
            <h2 className="text-base font-semibold text-ink md:text-lg">{title}</h2>
            {description ? <p className="mt-1 text-sm leading-6 text-ink/64">{description}</p> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn("space-y-4", contentClassName)}>{children}</div>
    </Card>
  );
}
