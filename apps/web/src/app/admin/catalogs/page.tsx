"use client";

import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/ui/page-header";
import { apiFetch } from "@/lib/api";

export default function AdminCatalogsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["catalogs"],
    queryFn: () => apiFetch<Array<{ id: string; key: string; label: string; normalization_mode: string }>>("/api/v1/admin/catalogs")
  });
  const [catalogKey, setCatalogKey] = useState("");
  const [catalogLabel, setCatalogLabel] = useState("");
  const [valueInputs, setValueInputs] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createCatalogMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/catalogs", { method: "POST", body: JSON.stringify({ key: catalogKey, label: catalogLabel }) }),
    onSuccess: async () => {
      setCatalogKey("");
      setCatalogLabel("");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["catalogs"] });
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Kataloge" description="Kataloge, Werte und Merge-Vorbereitung fuer normalisierte Auswahlwerte." />
      <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
        <div className="grid gap-3 md:grid-cols-3">
          <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setCatalogKey(event.target.value)} placeholder="catalog_key" value={catalogKey} />
          <input className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none" onChange={(event) => setCatalogLabel(event.target.value)} placeholder="Label" value={catalogLabel} />
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!catalogKey || !catalogLabel || createCatalogMutation.isPending} onClick={() => createCatalogMutation.mutate()} type="button">
            Katalog anlegen
          </button>
        </div>
        {errorMessage ? <p className="mt-3 text-sm text-red-600">{errorMessage}</p> : null}
      </div>
      <div className="grid gap-4">
        {data?.map((catalog) => (
          <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={catalog.id}>
            <h2 className="text-lg font-semibold">{catalog.label}</h2>
            <p className="text-sm text-ink/70">
              {catalog.key} · {catalog.normalization_mode}
            </p>
            <div className="mt-4 flex flex-col gap-3 md:flex-row">
              <input
                className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none"
                onChange={(event) => setValueInputs((current) => ({ ...current, [catalog.id]: event.target.value }))}
                placeholder="Neuen Katalogwert anlegen"
                value={valueInputs[catalog.id] ?? ""}
              />
              <button
                className="rounded-full border border-border px-4 py-2 text-sm"
                onClick={() =>
                  apiFetch(`/api/v1/admin/catalogs/${catalog.id}/values`, {
                    method: "POST",
                    body: JSON.stringify({ canonical_value: valueInputs[catalog.id] })
                  })
                    .then(async () => {
                      setValueInputs((current) => ({ ...current, [catalog.id]: "" }));
                      setErrorMessage(null);
                      await queryClient.invalidateQueries({ queryKey: ["catalogs"] });
                    })
                    .catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Wert hinzufuegen
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
