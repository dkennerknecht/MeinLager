"use client";

import { ReactNode } from "react";
import { X } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Sheet({
  title,
  children,
  open = true,
  onClose,
  className
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
  onClose?: () => void;
  className?: string;
}) {
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 flex bg-ink/28 backdrop-blur-[2px] lg:hidden">
      <div className="ml-auto w-[88vw] max-w-sm p-3">
        <Card className={cn("h-full space-y-4 overflow-y-auto bg-surface", className)}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold">{title}</h3>
            <button
              aria-label="Navigation schliessen"
              className="rounded-full border border-border bg-surface-strong p-2 text-ink"
              onClick={onClose}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {children}
        </Card>
      </div>
    </div>
  );
}
