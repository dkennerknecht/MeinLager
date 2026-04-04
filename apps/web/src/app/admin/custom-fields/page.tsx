"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/ui/page-header";
import { createCustomField } from "@/features/custom-fields/api";
import { useCustomFields } from "@/features/custom-fields/hooks";

export default function AdminCustomFieldsPage() {
  const queryClient = useQueryClient();
  const { data } = useCustomFields();
  const fields = (data as Array<{ id: string; label: string; scope_type: string }> | undefined) ?? [];
  const [keyValue, setKeyValue] = useState("");
  const [labelValue, setLabelValue] = useState("");
  const [scopeType, setScopeType] = useState("RESERVATION");
  const [dataType, setDataType] = useState("TEXT");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createCustomField({
        key: keyValue,
        label: labelValue,
        scope_type: scopeType,
        data_type: dataType
      }),
    onSuccess: async () => {
      setKeyValue("");
      setLabelValue("");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["custom-fields"] });
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Custom Fields" description="Freie Zusatzfelder fuer Reservierungen und Inventur-Rows." />
      <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
        <div className="grid gap-3 md:grid-cols-4">
          <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setKeyValue(event.target.value)} placeholder="key" value={keyValue} />
          <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setLabelValue(event.target.value)} placeholder="Label" value={labelValue} />
          <select className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setScopeType(event.target.value)} value={scopeType}>
            {["RESERVATION", "INVENTORY_ROW"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setDataType(event.target.value)} value={dataType}>
            {["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <button className="mt-4 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!keyValue || !labelValue || mutation.isPending} onClick={() => mutation.mutate()} type="button">
          Feld anlegen
        </button>
        {errorMessage ? <p className="mt-3 text-sm text-red-600">{errorMessage}</p> : null}
      </div>
      <div className="grid gap-4">
        {fields.map((field) => (
          <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={field.id}>
            <h2 className="text-lg font-semibold">{field.label}</h2>
            <p className="text-sm text-ink/70">{field.scope_type}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
