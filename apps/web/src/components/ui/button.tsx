"use client";

import { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function Button({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-[color:var(--app-accent-contrast)] shadow-sm transition hover:bg-accent-strong disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}
