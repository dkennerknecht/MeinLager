"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { apiFetch } from "@/lib/api";
import { useMeta } from "@/features/items/hooks";
import { addAttributeToSet, assignAttributeSet, createAttributeSet } from "@/features/technical-fields/api";
import { useAttributeSets } from "@/features/technical-fields/hooks";
import { getNamedIcon, iconRegistry } from "@/lib/icon-registry";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none";

export default function AdminTechnicalFieldsPage() {
  const queryClient = useQueryClient();
  const { data } = useAttributeSets();
  const { data: meta } = useMeta();
  const sets = (data as Array<{ id: string; name: string; attributes: Array<{ id: string; label: string }> }> | undefined) ?? [];
  const [setName, setSetName] = useState("");
  const [setDescription, setSetDescription] = useState("");
  const [attributeKey, setAttributeKey] = useState("");
  const [attributeLabel, setAttributeLabel] = useState("");
  const [attributeDataType, setAttributeDataType] = useState("TEXT");
  const [categoryName, setCategoryName] = useState("");
  const [categoryIcon, setCategoryIcon] = useState("Boxes");
  const [itemTypeName, setItemTypeName] = useState("");
  const [itemTypeIcon, setItemTypeIcon] = useState("Package");
  const [assignmentSelection, setAssignmentSelection] = useState<Record<string, { category_id?: string; item_type_id?: string }>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["attribute-sets"] });
    await queryClient.invalidateQueries({ queryKey: ["meta"] });
  };

  const createSetMutation = useMutation({
    mutationFn: () =>
      createAttributeSet({
        name: setName,
        description: setDescription,
        attributes: attributeKey && attributeLabel ? [{ key: attributeKey, label: attributeLabel, data_type: attributeDataType, position: 0 }] : []
      }),
    onSuccess: async () => {
      setSetName("");
      setSetDescription("");
      setAttributeKey("");
      setAttributeLabel("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const createCategoryMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/categories", { method: "POST", body: JSON.stringify({ name: categoryName, icon_name: categoryIcon }) }),
    onSuccess: async () => {
      setCategoryName("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const createTypeMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/item-types", { method: "POST", body: JSON.stringify({ name: itemTypeName, icon_name: itemTypeIcon }) }),
    onSuccess: async () => {
      setItemTypeName("");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attribut-Sets"
        subtitle="Globale Felddefinitionen"
        description="Sets können Kategorien, Typen oder Kombinationen daraus zugewiesen werden."
        meta={[`${sets.length} Sets`, `${meta?.categories.length ?? 0} Kategorien`, `${meta?.item_types.length ?? 0} Typen`]}
      />
      {errorMessage ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorMessage}</p> : null}
      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard description="Neue Kategorie inklusive Icon anlegen." title="Kategorie">
          <input className={inputClassName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Name" value={categoryName} />
          <select className={inputClassName} onChange={(event) => setCategoryIcon(event.target.value)} value={categoryIcon}>
            {Object.keys(iconRegistry).map((iconName) => (
              <option key={iconName} value={iconName}>
                {iconName}
              </option>
            ))}
          </select>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!categoryName || createCategoryMutation.isPending} onClick={() => createCategoryMutation.mutate()} type="button">
            Kategorie speichern
          </button>
        </SectionCard>
        <SectionCard description="Typen steuern Icons und können Attribut-Sets mittragen." title="Typ">
          <input className={inputClassName} onChange={(event) => setItemTypeName(event.target.value)} placeholder="Name" value={itemTypeName} />
          <select className={inputClassName} onChange={(event) => setItemTypeIcon(event.target.value)} value={itemTypeIcon}>
            {Object.keys(iconRegistry).map((iconName) => (
              <option key={iconName} value={iconName}>
                {iconName}
              </option>
            ))}
          </select>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!itemTypeName || createTypeMutation.isPending} onClick={() => createTypeMutation.mutate()} type="button">
            Typ speichern
          </button>
        </SectionCard>
        <SectionCard description="Attribut-Set mit optional erstem Attribut in einem Schritt anlegen." title="Neues Set">
          <input className={inputClassName} onChange={(event) => setSetName(event.target.value)} placeholder="Set-Name" value={setName} />
          <input className={inputClassName} onChange={(event) => setSetDescription(event.target.value)} placeholder="Beschreibung" value={setDescription} />
          <div className="grid gap-3 md:grid-cols-2">
            <input className={inputClassName} onChange={(event) => setAttributeKey(event.target.value)} placeholder="Attribut key" value={attributeKey} />
            <input className={inputClassName} onChange={(event) => setAttributeLabel(event.target.value)} placeholder="Attribut label" value={attributeLabel} />
          </div>
          <select className={inputClassName} onChange={(event) => setAttributeDataType(event.target.value)} value={attributeDataType}>
            {["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"].map((dataType) => (
              <option key={dataType} value={dataType}>
                {dataType}
              </option>
            ))}
          </select>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!setName || createSetMutation.isPending} onClick={() => createSetMutation.mutate()} type="button">
            Set speichern
          </button>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard description="Kategorien mit den ausgewählten Icons." title="Kategorien">
          <div className="space-y-3">
            {(meta?.categories ?? []).map((category) => {
              const Icon = getNamedIcon(category.icon_name, "Boxes");
              return (
                <DataRow
                  key={category.id}
                  meta={<StatusPill tone="accent">Kategorie</StatusPill>}
                  description={category.id}
                  title={
                    <span className="inline-flex items-center gap-2">
                      <Icon className="h-4 w-4 text-accentDark" />
                      {category.name}
                    </span>
                  }
                />
              );
            })}
          </div>
        </SectionCard>
        <SectionCard description="Typen mit eigenen Icons für die UI-Auflösung." title="Typen">
          <div className="space-y-3">
            {(meta?.item_types ?? []).map((itemType) => {
              const Icon = getNamedIcon(itemType.icon_name, "Package");
              return (
                <DataRow
                  key={itemType.id}
                  meta={<StatusPill tone="accent">Typ</StatusPill>}
                  description={itemType.id}
                  title={
                    <span className="inline-flex items-center gap-2">
                      <Icon className="h-4 w-4 text-accentDark" />
                      {itemType.name}
                    </span>
                  }
                />
              );
            })}
          </div>
        </SectionCard>
      </div>
      <div className="space-y-4">
        {sets.map((set) => (
          <SectionCard description={`${set.attributes.length} Attribute in diesem Set.`} key={set.id} title={set.name}>
            <div className="space-y-3">
              {set.attributes.map((attribute) => (
                <DataRow key={attribute.id} meta={<StatusPill tone="neutral">Attribut</StatusPill>} title={attribute.label} />
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_auto]">
              <button
                className="rounded-full border border-border px-4 py-2 text-sm"
                onClick={() =>
                  addAttributeToSet(set.id, {
                    key: `attr_${Date.now()}`,
                    label: "Neues Attribut",
                    data_type: "TEXT",
                    position: set.attributes.length + 1
                  }).then(refresh).catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Attribut hinzufügen
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <select
                className={inputClassName}
                onChange={(event) =>
                  setAssignmentSelection((current) => ({
                    ...current,
                    [set.id]: { ...current[set.id], category_id: event.target.value || undefined }
                  }))
                }
                value={assignmentSelection[set.id]?.category_id ?? ""}
              >
                <option value="">Nur Typ oder leer</option>
                {(meta?.categories ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    Kategorie: {category.name}
                  </option>
                ))}
              </select>
              <select
                className={inputClassName}
                onChange={(event) =>
                  setAssignmentSelection((current) => ({
                    ...current,
                    [set.id]: { ...current[set.id], item_type_id: event.target.value || undefined }
                  }))
                }
                value={assignmentSelection[set.id]?.item_type_id ?? ""}
              >
                <option value="">Nur Kategorie oder leer</option>
                {(meta?.item_types ?? []).map((itemType) => (
                  <option key={itemType.id} value={itemType.id}>
                    Typ: {itemType.name}
                  </option>
                ))}
              </select>
              <button
                className="rounded-full border border-border px-4 py-2 text-sm"
                onClick={() =>
                  assignAttributeSet(set.id, {
                    category_id: assignmentSelection[set.id]?.category_id,
                    item_type_id: assignmentSelection[set.id]?.item_type_id
                  }).then(refresh).catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Zuweisung speichern
              </button>
            </div>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
