"use client";

import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, BookMarked, Search } from "lucide-react";

import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { DataRow } from "@/components/ui/data-row";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Toolbar } from "@/components/ui/toolbar";
import { apiFetch } from "@/lib/api";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";

type CatalogValue = { id?: string; value: string; canonical_value?: string };
type Catalog = {
  id: string;
  key: string;
  label: string;
  normalization_mode: string;
  values?: CatalogValue[];
};

export default function AdminCatalogsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["catalogs"],
    queryFn: () => apiFetch<Catalog[]>("/api/v1/admin/catalogs")
  });
  const [catalogKey, setCatalogKey] = useState("");
  const [catalogLabel, setCatalogLabel] = useState("");
  const [valueInputs, setValueInputs] = useState<Record<string, string>>({});
  const [searchInputs, setSearchInputs] = useState<Record<string, string>>({});
  const [searchResults, setSearchResults] = useState<Record<string, Array<{ id?: string; value: string; canonical_value?: string }>>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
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
      <PageHeader
        title="Kataloge"
        subtitle="Normalisierung"
        description="Kataloge, Werte und Zusammenführungen für normalisierte Auswahlwerte."
        meta={[`${data?.length ?? 0} Kataloge`]}
      />
      <AnchoredErrorNotice message={errorMessage} />
      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard description="Neuen Katalog mit Schlüssel und Label anlegen." icon={BookMarked} title="Katalog anlegen">
          <div className="grid gap-3 md:grid-cols-2">
            <input className={inputClassName} onChange={(event) => setCatalogKey(event.target.value)} placeholder="catalog_key" value={catalogKey} />
            <input className={inputClassName} onChange={(event) => setCatalogLabel(event.target.value)} placeholder="Label" value={catalogLabel} />
          </div>
          <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50" disabled={!catalogKey || !catalogLabel || createCatalogMutation.isPending} onClick={() => createCatalogMutation.mutate()} type="button">
            Katalog anlegen
          </button>
        </SectionCard>
        <SectionCard description="Bestehende Kataloge durchsuchen, Werte ergänzen und Kandidaten zum Zusammenführen prüfen." icon={Search} title="Katalogübersicht">
          <div className="space-y-3">
            {data?.map((catalog) => (
              <DataRow
                key={catalog.id}
                meta={<StatusPill tone="neutral">{catalog.normalization_mode}</StatusPill>}
                description={catalog.key}
                title={catalog.label}
              />
            ))}
          </div>
        </SectionCard>
      </div>
      <div className="space-y-4">
        {data?.map((catalog) => (
          <SectionCard
            description={`${catalog.key} · ${catalog.normalization_mode}`}
            icon={ArrowRightLeft}
            key={catalog.id}
            title={catalog.label}
          >
            <Toolbar className="md:grid md:grid-cols-[1fr_auto]">
              <input
                className={inputClassName}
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
                      await queryClient.invalidateQueries({ queryKey: ["meta"] });
                    })
                    .catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Wert hinzufügen
              </button>
            </Toolbar>
            {catalog.values?.length ? (
              <div className="flex flex-wrap gap-2">
                {catalog.values.map((value) => (
                  <span
                    className="rounded-full border border-border bg-surface-strong px-3 py-1 text-xs font-semibold text-ink/72"
                    key={value.id ?? value.value}
                  >
                    {value.canonical_value ?? value.value}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink/58">Noch keine Werte vorhanden.</p>
            )}
            <Toolbar className="md:grid md:grid-cols-[1fr_auto]">
              <input
                className={inputClassName}
                onChange={(event) => setSearchInputs((current) => ({ ...current, [catalog.id]: event.target.value }))}
                placeholder="Werte zum Zusammenführen suchen"
                value={searchInputs[catalog.id] ?? ""}
              />
              <button
                className="rounded-full border border-border px-4 py-2 text-sm"
                onClick={() =>
                  apiFetch<Array<{ id?: string; value: string; canonical_value?: string }>>(`/api/v1/suggestions/catalogs/${catalog.key}`, {
                    searchParams: { q: searchInputs[catalog.id] ?? "" }
                  })
                    .then((results) => {
                      setSearchResults((current) => ({ ...current, [catalog.id]: results }));
                      setErrorMessage(null);
                    })
                    .catch((error: Error) => setErrorMessage(error.message))
                }
                type="button"
              >
                Suchen
              </button>
            </Toolbar>
            <div className="space-y-3">
              {(searchResults[catalog.id] ?? []).map((result) => (
                <div className="rounded-3xl border border-border/85 bg-surface/80 p-4" key={result.id ?? result.value}>
                  <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                    <div>
                      <p className="text-sm font-semibold">{result.value}</p>
                      <p className="mt-1 text-xs text-ink/60">Aktuell kanonisch: {result.canonical_value || result.value}</p>
                    </div>
                    <input
                      className={inputClassName}
                      onChange={(event) => setMergeTargets((current) => ({ ...current, [result.id ?? result.value]: event.target.value }))}
                      placeholder="Zielwert"
                      value={mergeTargets[result.id ?? result.value] ?? result.canonical_value ?? ""}
                    />
                    <button
                      className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-50"
                      disabled={!result.id}
                      onClick={() =>
                        apiFetch(`/api/v1/admin/catalog-values/${result.id}/merge`, {
                          method: "POST",
                          body: JSON.stringify({ canonical_value: mergeTargets[result.id ?? result.value] || result.value })
                        })
                          .then(async () => {
                            setErrorMessage(null);
                            await queryClient.invalidateQueries({ queryKey: ["catalogs"] });
                          })
                          .catch((error: Error) => setErrorMessage(error.message))
                      }
                      type="button"
                    >
                      Zusammenführen
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
