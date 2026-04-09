"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ListFilter, Rows3 } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { createCustomField } from "@/features/custom-fields/api";
import { useCustomFields } from "@/features/custom-fields/hooks";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";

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
      <PageHeader
        title="Freie Felder"
        subtitle="Zusatzdaten"
        description="Freie Zusatzfelder für Reservierungen und Inventurzeilen."
        meta={[`${fields.length} Felder`]}
      />
      <AnchoredErrorNotice message={errorMessage} />
      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard description="Neue freie Felder für Reservierungen oder Inventurzeilen definieren." icon={Rows3} title="Feld anlegen">
          <div className="grid gap-3 md:grid-cols-2">
            <input className={inputClassName} onChange={(event) => setKeyValue(event.target.value)} placeholder="key" value={keyValue} />
            <input className={inputClassName} onChange={(event) => setLabelValue(event.target.value)} placeholder="Label" value={labelValue} />
            <select className={inputClassName} onChange={(event) => setScopeType(event.target.value)} value={scopeType}>
              {["RESERVATION", "INVENTORY_ROW"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <select className={inputClassName} onChange={(event) => setDataType(event.target.value)} value={dataType}>
              {["TEXT", "NUMBER", "BOOLEAN", "SELECT", "MULTISELECT", "DATE"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50" disabled={!keyValue || !labelValue || mutation.isPending} onClick={() => mutation.mutate()} type="button">
            Feld anlegen
          </button>
        </SectionCard>
        <SectionCard description="Bestehende freie Felder nach Einsatzbereich organisiert." icon={ListFilter} title="Bestehende Felder">
          <div className="space-y-3">
            {fields.map((field) => (
              <DataRow
                key={field.id}
                meta={<StatusPill tone="accent">{field.scope_type}</StatusPill>}
                description="Verfügbar für Zusatzdaten außerhalb der Artikel-Attribut-Sets."
                title={field.label}
              />
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
