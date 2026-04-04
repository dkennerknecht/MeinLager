"use client";

import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type ItemFormValues = {
  name: string;
  manufacturer?: string;
  description?: string;
  category_id?: string;
  item_type_id?: string;
  unit?: string;
  minimum_stock?: number;
};

type ItemFormProps = {
  categories?: Array<{ id: string; name: string }>;
  itemTypes?: Array<{ id: string; name: string }>;
  defaultValues?: Partial<ItemFormValues>;
  onSubmit?: (values: ItemFormValues) => void | Promise<void>;
  pending?: boolean;
  errorMessage?: string | null;
  submitLabel?: string;
};

const selectClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none";

export function ItemForm({
  categories = [],
  itemTypes = [],
  defaultValues,
  onSubmit,
  pending = false,
  errorMessage,
  submitLabel = "Artikel speichern"
}: ItemFormProps) {
  const { register, handleSubmit } = useForm<ItemFormValues>({
    defaultValues: { unit: "pcs", ...defaultValues }
  });

  return (
    <Card>
      <form className="space-y-4" onSubmit={handleSubmit((values) => onSubmit?.(values))}>
        <Input placeholder="Name" {...register("name", { required: true })} />
        <Input placeholder="Hersteller" {...register("manufacturer")} />
        <Input placeholder="Beschreibung" {...register("description")} />
        <select aria-label="Kategorie" className={selectClassName} {...register("category_id")}>
          <option value="">Kategorie waehlen</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select aria-label="Typ" className={selectClassName} {...register("item_type_id")}>
          <option value="">Typ waehlen</option>
          {itemTypes.map((itemType) => (
            <option key={itemType.id} value={itemType.id}>
              {itemType.name}
            </option>
          ))}
        </select>
        <Input placeholder="Einheit" {...register("unit")} />
        <Input placeholder="Mindestbestand" type="number" step="0.001" {...register("minimum_stock", { valueAsNumber: true })} />
        {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
        <Button disabled={pending} type="submit">
          {pending ? "Speichert..." : submitLabel}
        </Button>
      </form>
    </Card>
  );
}
