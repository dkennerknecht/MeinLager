import { ReactNode } from "react";

import { cn } from "@/lib/utils";

const toneMap = {
  neutral: "border-border bg-surface-strong text-muted",
  accent: "border-accent/25 bg-accent-soft text-accent-strong",
  success: "border-success/35 bg-success-soft text-success",
  warning: "border-warning/35 bg-warning-soft text-warning",
  danger: "border-danger/35 bg-danger-soft text-danger"
} as const;

export function Badge({
  children,
  tone = "neutral",
  className
}: {
  children: ReactNode;
  tone?: keyof typeof toneMap;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex rounded-full border px-3 py-1 text-xs font-semibold", toneMap[tone], className)}>
      {children}
    </span>
  );
}
