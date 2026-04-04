import { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-[28px] border border-border/90 bg-white/90 p-5 shadow-panel backdrop-blur-sm", className)}>{children}</div>;
}
