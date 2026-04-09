"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function ReservationForm({ onSubmit }: { onSubmit?: (values: { quantity: number; target_label: string }) => void }) {
  const { register, handleSubmit } = useForm<{ quantity: number; target_label: string }>();
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Reservierung anlegen</h3>
        <p className="mt-1 text-sm text-ink/68">Reduziert nur den verfügbaren Bestand, nicht den physischen Lagerbestand.</p>
      </div>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Menge" type="number" inputMode="numeric" min="1" step="1" {...register("quantity", { valueAsNumber: true })} />
        <Input placeholder="Ziel" {...register("target_label", { required: true })} />
        <Button type="submit">Reservieren</Button>
      </form>
    </Card>
  );
}
