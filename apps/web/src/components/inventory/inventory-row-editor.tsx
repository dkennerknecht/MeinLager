"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function InventoryRowEditor({ onSubmit }: { onSubmit?: (values: { counted_stock?: number; note?: string }) => void }) {
  const { register, handleSubmit } = useForm<{ counted_stock?: number; note?: string }>();
  return (
    <Card>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Gezählter Bestand" type="number" step="0.001" {...register("counted_stock", { valueAsNumber: true })} />
        <Input placeholder="Notiz" {...register("note")} />
        <Button type="submit">Row speichern</Button>
      </form>
    </Card>
  );
}
