"use client";

import { InputHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong",
        className
      )}
      {...props}
    />
  );
}
