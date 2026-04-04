"use client";

import { Button } from "@/components/ui/button";

export function ConfirmAction({ label, onConfirm }: { label: string; onConfirm?: () => void }) {
  return <Button onClick={onConfirm}>{label}</Button>;
}
