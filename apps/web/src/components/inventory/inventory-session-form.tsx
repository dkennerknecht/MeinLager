"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function InventorySessionForm({ onSubmit }: { onSubmit?: (values: { name: string }) => void }) {
  const { register, handleSubmit } = useForm<{ name: string }>();
  return (
    <Card>
      <form className="space-y-4" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Inventurname" {...register("name", { required: true })} />
        <Button type="submit">Session anlegen</Button>
      </form>
    </Card>
  );
}
