import { ReactNode } from "react";

import { cn } from "@/lib/utils";

const toneMap = {
  neutral: "border-border bg-white text-ink/75",
  accent: "border-accent/30 bg-accent/10 text-accentDark",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warning: "border-amber-300 bg-amber-50 text-amber-800",
  danger: "border-rose-200 bg-rose-50 text-rose-700"
} as const;

export function StatusPill({
  children,
  tone = "neutral",
  className
}: {
  children: ReactNode;
  tone?: keyof typeof toneMap;
  className?: string;
}) {
  return <span className={cn("inline-flex rounded-full border px-3 py-1 text-xs font-semibold", toneMap[tone], className)}>{children}</span>;
}
