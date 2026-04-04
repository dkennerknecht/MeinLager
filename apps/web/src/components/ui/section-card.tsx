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
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {Icon ? (
            <span className="rounded-2xl bg-accent/10 p-2 text-accentDark">
              <Icon className="h-5 w-5" />
            </span>
          ) : null}
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {description ? <p className="text-sm text-ink/68">{description}</p> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn("space-y-4", contentClassName)}>{children}</div>
    </Card>
  );
}
