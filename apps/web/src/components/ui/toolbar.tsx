import { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-panel md:flex-row md:flex-wrap md:items-center",
        className
      )}
    >
      {children}
    </div>
  );
}
