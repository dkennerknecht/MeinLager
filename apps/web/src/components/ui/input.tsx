"use client";

import { InputHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn("w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none", className)}
      {...props}
    />
  );
}
