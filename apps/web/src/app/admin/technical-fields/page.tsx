"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PencilLine } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { DataRow } from "@/components/ui/data-row";
import { IconPicker } from "@/components/ui/icon-picker";
import { useI18n } from "@/components/ui/i18n-provider";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { ApiRequestError, apiFetch } from "@/lib/api";
import { useMeta } from "@/features/items/hooks";
import { addAttributeToSet, assignAttributeSet, createAttributeSet, updateAttribute } from "@/features/technical-fields/api";
import { useAttributeSets } from "@/features/technical-fields/hooks";
import type { AttributeSet } from "@/features/technical-fields/types";
import { getNamedIcon } from "@/lib/icon-registry";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";
const attributeDataTypes = ["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"];

type AttributeDraft = {
  key: string;
  label: string;
  data_type: string;
  required: boolean;
  position: number;
  unit: string;
  help_text: string;
};

function createAttributeDraft(attribute: AttributeSet["attributes"][number]): AttributeDraft {
  return {
    key: attribute.key,
    label: attribute.label,
    data_type: attribute.data_type,
    required: attribute.required,
    position: attribute.position,
    unit: attribute.unit ?? "",
    help_text: attribute.help_text ?? ""
  };
}

export default function AdminTechnicalFieldsPage() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const { data } = useAttributeSets();
  const { data: meta } = useMeta();
  const sets = (data as AttributeSet[] | undefined) ?? [];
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
  const [editingAttributes, setEditingAttributes] = useState<Record<string, AttributeDraft>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteCategoryIntent, setDeleteCategoryIntent] = useState<{
    id: string;
    name: string;
    force: boolean;
    message: string | null;
    affectedItems: number | null;
  } | null>(null);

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
      setStatusMessage("Attribut-Set gespeichert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const createCategoryMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/categories", { method: "POST", body: JSON.stringify({ name: categoryName, icon_name: categoryIcon }) }),
    onSuccess: async () => {
      setCategoryName("");
      setStatusMessage("Kategorie gespeichert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) =>
      apiFetch<{ ok: boolean; affected_items: number }>(`/api/v1/admin/categories/${id}`, {
        method: "DELETE",
        searchParams: { force: force ? "true" : undefined },
      }),
    onSuccess: async (result) => {
      setDeleteCategoryIntent(null);
      setStatusMessage(
        result.affected_items
          ? `Kategorie gelöscht. ${result.affected_items} Artikel haben jetzt keine Kategorie mehr.`
          : "Kategorie gelöscht."
      );
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => {
      if (error instanceof ApiRequestError && error.status === 409 && error.message.includes("Confirm deletion again")) {
        const countMatch = error.message.match(/ist noch (\d+) Artikeln/i);
        const affectedItems = countMatch ? Number(countMatch[1]) : null;
        setDeleteCategoryIntent((current) =>
          current
            ? {
                ...current,
                force: true,
                message: error.message,
                affectedItems,
              }
            : null
        );
        return;
      }
      setDeleteCategoryIntent(null);
      setErrorMessage(error.message);
    },
  });

  const createTypeMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/item-types", { method: "POST", body: JSON.stringify({ name: itemTypeName, icon_name: itemTypeIcon }) }),
    onSuccess: async () => {
      setItemTypeName("");
      setStatusMessage("Typ gespeichert.");
      setErrorMessage(null);
      await refresh();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const beginAttributeEdit = (attribute: AttributeSet["attributes"][number]) => {
    setEditingAttributes((current) => ({
      ...current,
      [attribute.id]: current[attribute.id] ?? createAttributeDraft(attribute)
    }));
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const updateAttributeDraft = (attributeId: string, patch: Partial<AttributeDraft>) => {
    setEditingAttributes((current) => ({
      ...current,
      [attributeId]: { ...current[attributeId], ...patch }
    }));
  };

  const cancelAttributeEdit = (attributeId: string) => {
    setEditingAttributes((current) => {
      const next = { ...current };
      delete next[attributeId];
      return next;
    });
  };

  const saveAttributeEdit = async (attributeId: string) => {
    const draft = editingAttributes[attributeId];
    if (!draft) {
      return;
    }
    try {
      await updateAttribute(attributeId, {
        key: draft.key,
        label: draft.label,
        data_type: draft.data_type,
        required: draft.required,
        position: Number(draft.position),
        unit: draft.unit || null,
        help_text: draft.help_text || null
      });
      cancelAttributeEdit(attributeId);
      setStatusMessage("Attribut gespeichert.");
      setErrorMessage(null);
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Attribut konnte nicht gespeichert werden.");
    }
  };

  const runCategoryDelete = (categoryId: string, force = false) => {
    setErrorMessage(null);
    deleteCategoryMutation.mutate({ id: categoryId, force });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("admin.attributeSets")}
        subtitle={t("admin.attributeSetsSubtitle")}
        description={t("admin.attributeSetsDescription")}
        meta={[`${sets.length} Sets`, `${meta?.categories.length ?? 0} Kategorien`, `${meta?.item_types.length ?? 0} Typen`]}
      />
      <div className="rounded-2xl border border-border/70 bg-surface-strong/80 px-4 py-3 text-sm text-ink/70">
        {t("admin.sourceLanguageNote")}
      </div>
      {statusMessage ? <p className="rounded-2xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      <AnchoredErrorNotice message={errorMessage} />
      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard description={t("admin.categoryDescription")} title={t("admin.category")}>
          <input className={inputClassName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Name" value={categoryName} />
          <IconPicker label={t("admin.categoryIcon")} onChange={setCategoryIcon} value={categoryIcon} />
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50" disabled={!categoryName || createCategoryMutation.isPending} onClick={() => createCategoryMutation.mutate()} type="button">
            {t("admin.saveCategory")}
          </button>
        </SectionCard>
        <SectionCard description={t("admin.typeDescription")} title={t("admin.itemType")}>
          <input className={inputClassName} onChange={(event) => setItemTypeName(event.target.value)} placeholder="Name" value={itemTypeName} />
          <IconPicker label={t("admin.typeIcon")} onChange={setItemTypeIcon} value={itemTypeIcon} />
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50" disabled={!itemTypeName || createTypeMutation.isPending} onClick={() => createTypeMutation.mutate()} type="button">
            {t("admin.saveType")}
          </button>
        </SectionCard>
        <SectionCard description={t("admin.setDescription")} title={t("admin.newSet")}>
          <input className={inputClassName} onChange={(event) => setSetName(event.target.value)} placeholder="Name des Attribut-Sets" value={setName} />
          <input className={inputClassName} onChange={(event) => setSetDescription(event.target.value)} placeholder="Beschreibung" value={setDescription} />
          <div className="grid gap-3 md:grid-cols-2">
            <input className={inputClassName} onChange={(event) => setAttributeKey(event.target.value)} placeholder={t("admin.attributeKey")} value={attributeKey} />
            <input className={inputClassName} onChange={(event) => setAttributeLabel(event.target.value)} placeholder={t("admin.attributeLabel")} value={attributeLabel} />
          </div>
          <select className={inputClassName} onChange={(event) => setAttributeDataType(event.target.value)} value={attributeDataType}>
            {attributeDataTypes.map((dataType) => (
              <option key={dataType} value={dataType}>
                {dataType}
              </option>
            ))}
          </select>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50" disabled={!setName || createSetMutation.isPending} onClick={() => createSetMutation.mutate()} type="button">
            {t("admin.saveSet")}
          </button>
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard description="Kategorien mit den ausgewählten Icons." title="Kategorien">
          <div className="space-y-3">
            {(meta?.categories ?? []).map((category) => {
              const Icon = getNamedIcon(category.icon_name, "Boxes");
              return (
                <div className="space-y-2" key={category.id}>
                  <DataRow
                    action={
                      <button
                        className="inline-flex items-center gap-2 rounded-full border border-danger/35 px-4 py-2 text-sm text-danger transition hover:border-danger/60 hover:bg-danger-soft disabled:opacity-50"
                        disabled={deleteCategoryMutation.isPending}
                        onClick={() => {
                          setDeleteCategoryIntent({
                            id: category.id,
                            name: category.name,
                            force: false,
                            message: null,
                            affectedItems: null,
                          });
                          runCategoryDelete(category.id, false);
                        }}
                        type="button"
                      >
                        Kategorie löschen
                      </button>
                    }
                    meta={<StatusPill tone="accent">Kategorie</StatusPill>}
                    description={category.id}
                    title={
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-4 w-4 text-accent-strong" />
                        {category.name}
                      </span>
                    }
                  />
                  {deleteCategoryIntent?.id === category.id ? (
                    <div className="space-y-2 rounded-2xl border border-danger/35 bg-danger-soft px-4 py-3">
                      <p className="text-sm font-semibold text-danger">
                        {deleteCategoryIntent.message ??
                          `Kategorie '${deleteCategoryIntent.name}' wird geprüft...`}
                      </p>
                      <p className="text-xs text-danger/90">
                        {deleteCategoryIntent.force
                          ? `${deleteCategoryIntent.affectedItems ?? 0} Artikel verlieren bei Bestätigung ihre Kategorie.`
                          : "Bitte warten..."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="rounded-full border border-danger px-4 py-2 text-sm font-medium text-danger transition hover:bg-danger-soft disabled:opacity-50"
                          disabled={!deleteCategoryIntent.force || deleteCategoryMutation.isPending}
                          onClick={() => runCategoryDelete(category.id, deleteCategoryIntent.force)}
                          type="button"
                        >
                          {deleteCategoryIntent.force ? "Löschen endgültig bestätigen" : "Wird vorbereitet..."}
                        </button>
                        <button
                          className="rounded-full border border-border px-4 py-2 text-sm"
                          disabled={deleteCategoryMutation.isPending}
                          onClick={() => setDeleteCategoryIntent(null)}
                          type="button"
                        >
                          Abbrechen
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </SectionCard>
        <SectionCard description="Typen mit eigenen Icons für die Oberfläche." title="Typen">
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
                      <Icon className="h-4 w-4 text-accent-strong" />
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
                <div className="rounded-[24px] border border-border/80 bg-surface/80 p-4" key={attribute.id}>
                  <DataRow
                    action={
                      <button
                        className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm"
                        onClick={() => beginAttributeEdit(attribute)}
                        type="button"
                      >
                        <PencilLine className="h-4 w-4" />
                        {t("admin.edit")}
                      </button>
                    }
                    meta={<StatusPill tone={attribute.required ? "warning" : "neutral"}>{attribute.required ? t("admin.required") : attribute.data_type}</StatusPill>}
                    description={`Key: ${attribute.key}${attribute.unit ? ` · Einheit: ${attribute.unit}` : ""}${attribute.help_text ? ` · ${attribute.help_text}` : ""}`}
                    title={attribute.label}
                  />
                  {editingAttributes[attribute.id] ? (
                    <div className="mt-4 grid gap-3 rounded-[20px] border border-border/80 bg-surface-strong/80 p-4 md:grid-cols-2">
                      <input
                        className={inputClassName}
                        onChange={(event) => updateAttributeDraft(attribute.id, { label: event.target.value })}
                        placeholder={t("admin.attributeLabel")}
                        value={editingAttributes[attribute.id].label}
                      />
                      <input
                        className={inputClassName}
                        onChange={(event) => updateAttributeDraft(attribute.id, { key: event.target.value })}
                        placeholder={t("admin.attributeKey")}
                        value={editingAttributes[attribute.id].key}
                      />
                      <select
                        className={inputClassName}
                        onChange={(event) => updateAttributeDraft(attribute.id, { data_type: event.target.value })}
                        value={editingAttributes[attribute.id].data_type}
                      >
                        {attributeDataTypes.map((dataType) => (
                          <option key={dataType} value={dataType}>
                            {dataType}
                          </option>
                        ))}
                      </select>
                      <input
                        className={inputClassName}
                        min={0}
                        onChange={(event) => updateAttributeDraft(attribute.id, { position: Number(event.target.value) })}
                        placeholder="Position"
                        type="number"
                        value={editingAttributes[attribute.id].position}
                      />
                      <input
                        className={inputClassName}
                        onChange={(event) => updateAttributeDraft(attribute.id, { unit: event.target.value })}
                        placeholder="Einheit"
                        value={editingAttributes[attribute.id].unit}
                      />
                      <label className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink">
                        <input
                          checked={editingAttributes[attribute.id].required}
                          onChange={(event) => updateAttributeDraft(attribute.id, { required: event.target.checked })}
                          type="checkbox"
                        />
                        {t("admin.requiredField")}
                      </label>
                      <textarea
                        className="min-h-24 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden md:col-span-2"
                        onChange={(event) => updateAttributeDraft(attribute.id, { help_text: event.target.value })}
                        placeholder={t("admin.attributeHelp")}
                        value={editingAttributes[attribute.id].help_text}
                      />
                      <div className="flex gap-3 md:col-span-2">
                        <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast" onClick={() => void saveAttributeEdit(attribute.id)} type="button">
                          {t("admin.saveAttribute")}
                        </button>
                        <button className="rounded-full border border-border px-4 py-2 text-sm" onClick={() => cancelAttributeEdit(attribute.id)} type="button">
                          {t("common.cancel")}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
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
                  })
                    .then(async () => {
                      setStatusMessage("Attribut hinzugefügt.");
                      setErrorMessage(null);
                      await refresh();
                    })
                    .catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                {t("admin.addAttribute")}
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
                <option value="">{t("admin.categoryOnlyOrEmpty")}</option>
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
                <option value="">{t("admin.typeOnlyOrEmpty")}</option>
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
                  })
                    .then(async () => {
                      setStatusMessage("Zuweisung gespeichert.");
                      setErrorMessage(null);
                      await refresh();
                    })
                    .catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                {t("admin.saveAssignment")}
              </button>
            </div>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
