"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Sheet({
  id,
  title,
  children,
  open = true,
  onClose,
  className
}: {
  id: string;
  title: string;
  children: ReactNode;
  open?: boolean;
  onClose: () => void;
  className?: string;
}) {
  const headingId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeAtDesktop() {
      if (desktop.matches) onClose();
    }
    closeAtDesktop();
    desktop.addEventListener("change", closeAtDesktop);
    return () => desktop.removeEventListener("change", closeAtDesktop);
  }, [open, onClose]);

  return (
    <dialog
      aria-labelledby={headingId}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-ink open:flex backdrop:bg-ink/28 backdrop:backdrop-blur-[2px] lg:open:hidden"
      id={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      ref={ref}
    >
      {open ? (
        <div className="pointer-events-none w-[88vw] max-w-sm shrink-0 p-3">
          <Card className={cn("pointer-events-auto h-full space-y-4 overflow-y-auto overscroll-contain bg-surface", className)}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold" id={headingId}>{title}</h2>
              <button
                aria-label="Navigation schließen"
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
      ) : null}
    </dialog>
  );
}
