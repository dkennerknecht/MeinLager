import { ReactNode } from "react";

export function Badge({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accentDark">{children}</span>;
}
