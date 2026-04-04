import { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accentDark", className)}>
      {children}
    </span>
  );
}
