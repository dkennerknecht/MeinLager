"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Boxes, Cpu, Hammer, Package, ScanSearch, Shield, Wrench } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { apiFetch } from "@/lib/api";
import { useMeta } from "@/features/items/hooks";
import { addAttributeToSet, assignAttributeSet, createAttributeSet } from "@/features/technical-fields/api";
import { useAttributeSets } from "@/features/technical-fields/hooks";

const iconRegistry = {
  Boxes,
  Cpu,
  Hammer,
  Package,
  ScanSearch,
  Shield,
  Wrench
} as const;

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
      <PageHeader title="Attribut-Sets" description="Sets koennen Kategorien, Typen oder Kombinationen daraus zugewiesen werden." />
      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
          <h2 className="text-lg font-semibold">Kategorie anlegen</h2>
          <div className="mt-4 space-y-3">
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setCategoryName(event.target.value)} placeholder="Name" value={categoryName} />
            <select className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setCategoryIcon(event.target.value)} value={categoryIcon}>
              {Object.keys(iconRegistry).map((iconName) => (
                <option key={iconName} value={iconName}>
                  {iconName}
                </option>
              ))}
            </select>
            <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!categoryName || createCategoryMutation.isPending} onClick={() => createCategoryMutation.mutate()} type="button">
              Kategorie speichern
            </button>
          </div>
        </div>
        <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
          <h2 className="text-lg font-semibold">Typ anlegen</h2>
          <div className="mt-4 space-y-3">
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setItemTypeName(event.target.value)} placeholder="Name" value={itemTypeName} />
            <select className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setItemTypeIcon(event.target.value)} value={itemTypeIcon}>
              {Object.keys(iconRegistry).map((iconName) => (
                <option key={iconName} value={iconName}>
                  {iconName}
                </option>
              ))}
            </select>
            <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!itemTypeName || createTypeMutation.isPending} onClick={() => createTypeMutation.mutate()} type="button">
              Typ speichern
            </button>
          </div>
        </div>
        <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
          <h2 className="text-lg font-semibold">Neues Attribut-Set</h2>
          <div className="mt-4 space-y-3">
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setSetName(event.target.value)} placeholder="Set-Name" value={setName} />
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setSetDescription(event.target.value)} placeholder="Beschreibung" value={setDescription} />
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setAttributeKey(event.target.value)} placeholder="Erstes Attribut: key" value={attributeKey} />
            <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setAttributeLabel(event.target.value)} placeholder="Erstes Attribut: label" value={attributeLabel} />
            <select className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setAttributeDataType(event.target.value)} value={attributeDataType}>
              {["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"].map((dataType) => (
                <option key={dataType} value={dataType}>
                  {dataType}
                </option>
              ))}
            </select>
            <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!setName || createSetMutation.isPending} onClick={() => createSetMutation.mutate()} type="button">
              Set speichern
            </button>
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(meta?.categories ?? []).map((category) => {
          const Icon = iconRegistry[(category.icon_name as keyof typeof iconRegistry) ?? "Boxes"] ?? Boxes;
          return (
            <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={category.id}>
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-accentDark" />
                <h3 className="text-lg font-semibold">{category.name}</h3>
              </div>
            </div>
          );
        })}
        {(meta?.item_types ?? []).map((itemType) => {
          const Icon = iconRegistry[(itemType.icon_name as keyof typeof iconRegistry) ?? "Package"] ?? Package;
          return (
            <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={itemType.id}>
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-accentDark" />
                <h3 className="text-lg font-semibold">{itemType.name}</h3>
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid gap-4">
        {sets.map((set) => (
          <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={set.id}>
            <h2 className="text-lg font-semibold">{set.name}</h2>
            <p className="text-sm text-ink/70">{set.attributes.map((attribute) => attribute.label).join(", ")}</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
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
                Attribut hinzufuegen
              </button>
              <button
                className="rounded-full border border-border px-4 py-2 text-sm"
                onClick={() =>
                  assignAttributeSet(set.id, {
                    category_id: meta?.categories?.[0]?.id,
                    item_type_id: meta?.item_types?.[0]?.id
                  }).then(refresh).catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Demo-Zuweisung speichern
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
