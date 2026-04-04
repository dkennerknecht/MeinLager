"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function InventoryRowEditor({ onSubmit }: { onSubmit?: (values: { counted_stock?: number; note?: string }) => void }) {
  const { register, handleSubmit } = useForm<{ counted_stock?: number; note?: string }>();
  return (
    <Card className="space-y-4 bg-surface/55">
      <div>
        <h3 className="text-base font-semibold">Row bearbeiten</h3>
        <p className="mt-1 text-sm text-ink/68">Gezählten Bestand und Notiz pflegen, solange die Session nicht finalisiert ist.</p>
      </div>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Gezählter Bestand" type="number" step="0.001" {...register("counted_stock", { valueAsNumber: true })} />
        <Input placeholder="Notiz" {...register("note")} />
        <Button type="submit">Row speichern</Button>
      </form>
    </Card>
  );
}
