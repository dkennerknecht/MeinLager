"use client";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ItemAttributeValue } from "@/features/items/types";

type AttributeValueState = Record<string, string>;

export function buildAttributeValueState(attributes: ItemAttributeValue[]): AttributeValueState {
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
  message,
  embedded = false,
  description = "Dynamische Attribute werden zentral über Attribut-Sets gesteuert und hier pro Artikel gepflegt.",
  values,
  onValueChange
}: {
  title?: string | null;
  attributes?: ItemAttributeValue[];
  message?: string | null;
  embedded?: boolean;
  description?: string | null;
  values?: AttributeValueState;
  onValueChange?: (attributeId: string, value: string) => void;
}) {
  const draftValues = values ?? buildAttributeValueState(attributes);

  const content = (
    <>
      {title ? <h3 className="mb-2 text-lg font-semibold">{title}</h3> : null}
      {description ? <p className="mb-4 text-sm text-ink/70">{description}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {attributes.map((attribute) => (
          <label className="block rounded-2xl border border-border/75 bg-surface/70 p-3 text-sm" key={attribute.attribute_id}>
            <span className="mb-1 block font-medium text-ink">
              {attribute.label}
              {attribute.required ? " *" : ""}
            </span>
            {attribute.data_type === "BOOLEAN" ? (
              <select
                className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden"
                value={draftValues[attribute.attribute_id] ?? ""}
                onChange={(event) => onValueChange?.(attribute.attribute_id, event.target.value)}
              >
                <option value="">Nicht gesetzt</option>
                <option value="true">Ja</option>
                <option value="false">Nein</option>
              </select>
            ) : (
              <Input
                placeholder={attribute.data_type === "MULTISELECT" ? "Werte mit Komma trennen" : attribute.label}
                type={attribute.data_type === "NUMBER" ? "number" : attribute.data_type === "DATE" ? "date" : "text"}
                value={draftValues[attribute.attribute_id] ?? ""}
                onChange={(event) => onValueChange?.(attribute.attribute_id, event.target.value)}
              />
            )}
            {attribute.is_missing_required ? <span className="mt-1 block text-xs text-warning">Pflichtwert fehlt noch.</span> : null}
          </label>
        ))}
      </div>
      {message ? <p className="mt-4 text-sm text-ink/70">{message}</p> : null}
    </>
  );

  if (embedded) {
    return <div>{content}</div>;
  }

  return <Card>{content}</Card>;
}
