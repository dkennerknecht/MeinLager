"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function ReservationForm({ onSubmit }: { onSubmit?: (values: { quantity: number; target_label: string }) => void }) {
  const { register, handleSubmit } = useForm<{ quantity: number; target_label: string }>();
  return (
    <Card>
      <form className="space-y-3" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Menge" type="number" step="0.001" {...register("quantity", { valueAsNumber: true })} />
        <Input placeholder="Ziel" {...register("target_label", { required: true })} />
        <Button type="submit">Reservieren</Button>
      </form>
    </Card>
  );
}
