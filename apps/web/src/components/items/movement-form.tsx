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
    <Card>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Menge" type="number" step="0.001" {...register("quantity", { valueAsNumber: true })} />
        <Input placeholder="Typ (IN/OUT/CORRECTION)" {...register("movement_type")} />
        <Input placeholder="Grund" {...register("reason")} />
        <Button type="submit">Buchen</Button>
      </form>
    </Card>
  );
}
