"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ItemAttributeValue } from "@/features/items/types";

type AttributeValueState = Record<string, string>;

function buildInitialState(attributes: ItemAttributeValue[]): AttributeValueState {
  return Object.fromEntries(
    attributes.map((attribute) => [
      attribute.attribute_id,
      attribute.value_json?.join(", ") ??
        (attribute.value_text ??
          (attribute.value_number !== null && attribute.value_number !== undefined ? String(attribute.value_number) : null) ??
          (attribute.value_boolean !== null && attribute.value_boolean !== undefined ? String(attribute.value_boolean) : null) ??
          attribute.value_date ??
          "")
    ])
  );
}

export function CustomFieldsPanel({
  title = "Attribut-Sets",
  attributes = [],
  pending = false,
  message,
  onSubmit
}: {
  title?: string;
  attributes?: ItemAttributeValue[];
  pending?: boolean;
  message?: string | null;
  onSubmit?: (payload: Array<Record<string, unknown>>) => void | Promise<void>;
}) {
  const [values, setValues] = useState<AttributeValueState>(() => buildInitialState(attributes));

  useEffect(() => {
    setValues(buildInitialState(attributes));
  }, [attributes]);

  const handleSave = async () => {
    const payload = attributes.map((attribute) => {
      const rawValue = values[attribute.attribute_id] ?? "";
      return {
        attribute_id: attribute.attribute_id,
        value_text: ["TEXT", "SELECT"].includes(attribute.data_type) ? rawValue || null : null,
        value_number: attribute.data_type === "NUMBER" && rawValue !== "" ? Number(rawValue) : null,
        value_boolean: attribute.data_type === "BOOLEAN" && rawValue !== "" ? rawValue === "true" : null,
        value_date: attribute.data_type === "DATE" ? rawValue || null : null,
        value_json:
          attribute.data_type === "MULTISELECT"
            ? rawValue
                .split(",")
                .map((entry) => entry.trim())
                .filter(Boolean)
            : null
      };
    });
    await onSubmit?.(payload);
  };

  return (
    <Card>
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      <p className="mb-4 text-sm text-ink/70">Dynamische Attribute werden zentral über Attribut-Sets gesteuert und hier pro Artikel gepflegt.</p>
      <div className="space-y-3">
        {attributes.map((attribute) => (
          <label className="block rounded-2xl border border-border/75 bg-surface/70 p-3 text-sm" key={attribute.attribute_id}>
            <span className="mb-1 block font-medium text-ink">
              {attribute.label}
              {attribute.required ? " *" : ""}
            </span>
            {attribute.data_type === "BOOLEAN" ? (
              <select
                className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none"
                value={values[attribute.attribute_id] ?? ""}
                onChange={(event) => setValues((current) => ({ ...current, [attribute.attribute_id]: event.target.value }))}
              >
                <option value="">Nicht gesetzt</option>
                <option value="true">Ja</option>
                <option value="false">Nein</option>
              </select>
            ) : (
              <Input
                placeholder={attribute.data_type === "MULTISELECT" ? "Werte mit Komma trennen" : attribute.label}
                type={attribute.data_type === "NUMBER" ? "number" : attribute.data_type === "DATE" ? "date" : "text"}
                value={values[attribute.attribute_id] ?? ""}
                onChange={(event) => setValues((current) => ({ ...current, [attribute.attribute_id]: event.target.value }))}
              />
            )}
            {attribute.is_missing_required ? <span className="mt-1 block text-xs text-amber-700">Pflichtwert fehlt noch.</span> : null}
          </label>
        ))}
      </div>
      {message ? <p className="mt-4 text-sm text-ink/70">{message}</p> : null}
      {attributes.length ? (
        <Button className="mt-4" disabled={pending} onClick={handleSave} type="button">
          {pending ? "Speichert..." : "Attribute speichern"}
        </Button>
      ) : null}
    </Card>
  );
}
