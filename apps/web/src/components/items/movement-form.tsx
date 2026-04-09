"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function MovementForm({ onSubmit }: { onSubmit?: (values: { quantity: number; movement_type: string; reason: string }) => void }) {
  const { register, handleSubmit } = useForm<{ quantity: number; movement_type: string; reason: string }>({
    defaultValues: { movement_type: "IN", reason: "MANUAL" }
  });
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Bestandsbewegung</h3>
        <p className="mt-1 text-sm text-ink/68">Bucht Wareneingang, Entnahme oder Korrektur als signed delta.</p>
      </div>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Menge" type="number" inputMode="numeric" min="1" step="1" {...register("quantity", { valueAsNumber: true })} />
        <Input placeholder="Typ (IN/OUT/CORRECTION)" {...register("movement_type")} />
        <Input placeholder="Grund" {...register("reason")} />
        <Button type="submit">Buchen</Button>
      </form>
    </Card>
  );
}
