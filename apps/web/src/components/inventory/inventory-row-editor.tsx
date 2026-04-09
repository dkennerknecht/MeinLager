"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function InventoryRowEditor({ onSubmit }: { onSubmit?: (values: { counted_stock?: number; note?: string }) => void }) {
  const { register, handleSubmit } = useForm<{ counted_stock?: number; note?: string }>();
  return (
    <Card className="space-y-4 rounded-xl border border-border bg-surface-strong shadow-none">
      <div>
        <h3 className="text-base font-semibold">Zeile bearbeiten</h3>
      </div>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Gezählter Bestand" type="number" step="0.001" {...register("counted_stock", { valueAsNumber: true })} />
        <Input placeholder="Notiz" {...register("note")} />
        <Button type="submit">Zeile speichern</Button>
      </form>
    </Card>
  );
}
