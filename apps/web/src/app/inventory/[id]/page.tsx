"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ClipboardCheck, ScanSearch } from "lucide-react";
import { useParams } from "next/navigation";

import { InventoryRowEditor } from "@/components/inventory/inventory-row-editor";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DataRow } from "@/components/ui/data-row";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { useSession } from "@/components/ui/session-provider";
import { StatCard } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import {
  addInventoryRows,
  applyInventoryRowAiCountRun,
  countInventoryRowFromImage,
  finalizeInventorySession,
  updateInventoryRow
} from "@/features/inventory/api";
import { useInventorySession } from "@/features/inventory/hooks";
import type { AiCountRun } from "@/features/ai/types";
import { useItems } from "@/features/items/hooks";
import { isNotFoundError } from "@/lib/api";
import { hasRequiredRole } from "@/lib/roles";

export default function InventoryDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const { data, isLoading, error } = useInventorySession(params.id);
  const { data: items } = useItems();
  const [selectedItemId, setSelectedItemId] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rowFastSuggestions, setRowFastSuggestions] = useState<Record<string, AiCountRun>>({});
  const [rowFinalSuggestions, setRowFinalSuggestions] = useState<Record<string, AiCountRun>>({});
  const [rowFastErrorMessages, setRowFastErrorMessages] = useState<Record<string, string | null>>({});
  const [rowFinalErrorMessages, setRowFinalErrorMessages] = useState<Record<string, string | null>>({});
  const [rowApplyErrorMessages, setRowApplyErrorMessages] = useState<Record<string, string | null>>({});
  const [applyingRowId, setApplyingRowId] = useState<string | null>(null);
  const canEditInventory = hasRequiredRole(session, "EDITOR");

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["inventory-session", params.id] });
    await queryClient.invalidateQueries({ queryKey: ["inventory-sessions"] });
    await queryClient.invalidateQueries({ queryKey: ["items"] });
  };

  const addRowMutation = useMutation({
    mutationFn: (itemId: string) => addInventoryRows(params.id, [{ item_id: itemId }]),
    onSuccess: async () => {
      setSelectedItemId("");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const finalizeMutation = useMutation({
    mutationFn: () => finalizeInventorySession(params.id),
    onSuccess: async () => {
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  if (isLoading) {
    return <p>Lade Inventur...</p>;
  }

  if (isNotFoundError(error)) {
    return <NotFoundPanel kind="inventory" missingId={params.id} />;
  }

  if (error && !data) {
    return <p className="text-sm text-danger">{error.message}</p>;
  }

  if (!data) {
    return <NotFoundPanel kind="inventory" missingId={params.id} />;
  }

  const reviewedRows = data.rows.filter((row) => row.status === "COUNTED" || row.status === "REVIEWED").length;
  const changedRows = data.rows.filter((row) => row.delta && row.delta !== 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        subtitle="Inventur-Detail"
        description={`Status: ${data.status}`}
        meta={[`${data.rows.length} Zeilen`, `${changedRows} Abweichungen`]}
        action={canEditInventory ? (
          <ConfirmAction
            label="Finalisieren"
            onConfirm={() => {
              if (window.confirm("Inventur wirklich finalisieren?")) {
                finalizeMutation.mutate();
              }
            }}
          />
        ) : null}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={ClipboardCheck} label="Zeilen" tone="accent" value={data.rows.length} />
        <StatCard icon={ClipboardCheck} label="Geprüft" value={reviewedRows} />
        <StatCard icon={AlertTriangle} label="Delta ≠ 0" tone={changedRows ? "warning" : "default"} value={changedRows} />
      </div>
      {canEditInventory && data.status !== "FINALIZED" ? (
        <SectionCard description="Artikel in die Inventur aufnehmen. Der erwartete Bestand wird dabei festgehalten." icon={ClipboardCheck} title="Zeilen hinzufügen">
          <div className="flex flex-col gap-3 md:flex-row">
            <select
              aria-label="Artikel für Inventurzeile"
              className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden transition focus:border-accent/45 focus:bg-surface-strong"
              onChange={(event) => setSelectedItemId(event.target.value)}
              value={selectedItemId}
            >
              <option value="">Artikel für Inventurzeile wählen</option>
              {(items ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <button
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast shadow-sm disabled:opacity-50"
              disabled={!selectedItemId || addRowMutation.isPending}
              onClick={() => addRowMutation.mutate(selectedItemId)}
              type="button"
            >
              Zeile hinzufügen
            </button>
          </div>
        </SectionCard>
      ) : null}
      <SectionCard description="Jede Zeile zeigt Erwartungswert, Zählergebnis, Delta und den aktuellen Bearbeitungsstatus." icon={ClipboardCheck} title="Zeilen">
          <div className="space-y-4">
            {data.rows.map((row) => (
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-panel" key={row.id}>
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">{row.item_name}</h2>
                  <p className="mt-1 text-sm text-ink/68">
                    Erwartet {row.expected_stock ?? "-"} · Gezählt {row.counted_stock ?? "-"} · Delta {row.delta ?? "-"}
                  </p>
                </div>
                <StatusPill tone={row.status === "REVIEWED" ? "success" : row.status === "COUNTED" ? "accent" : row.status === "SKIPPED" ? "warning" : "neutral"}>
                  {row.status}
                </StatusPill>
              </div>
              <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
                {canEditInventory && data.status !== "FINALIZED" ? (
                  <InventoryRowEditor
                    onSubmit={async (values) => {
                      try {
                        await updateInventoryRow(row.id, values);
                        setErrorMessage(null);
                        await invalidate();
                      } catch (error) {
                        setErrorMessage(error instanceof Error ? error.message : "Zeile konnte nicht gespeichert werden.");
                      }
                    }}
                  />
                ) : (
                  <div className="rounded-xl border border-border bg-surface-strong p-4 text-sm text-ink/68">
                    {canEditInventory
                      ? "Nach der Finalisierung ist die Inventur schreibgeschützt."
                      : "Diese Inventur ist für dein Rollenprofil schreibgeschützt."}
                  </div>
                )}
                {canEditInventory && data.status !== "FINALIZED" ? (
                  <SectionCard
                    className="rounded-xl border border-border bg-surface-strong shadow-none"
                    description="Schnellwert per OpenCV, Finalwert per Count-ML."
                    icon={ScanSearch}
                    title="KI-Vorschlag"
                  >
                    <UploadDropzone
                      accept="image/*"
                      label="KI-Zählvorschlag für diese Zeile"
                      onFile={(file) => {
                        setRowFastSuggestions((current) => {
                          const next = { ...current };
                          delete next[row.id];
                          return next;
                        });
                        setRowFinalSuggestions((current) => {
                          const next = { ...current };
                          delete next[row.id];
                          return next;
                        });
                        setRowFastErrorMessages((current) => ({ ...current, [row.id]: null }));
                        setRowFinalErrorMessages((current) => ({ ...current, [row.id]: null }));
                        setRowApplyErrorMessages((current) => ({ ...current, [row.id]: null }));

                        countInventoryRowFromImage(row.id, file, { provider: "opencv" })
                          .then((result) => {
                            setRowFastSuggestions((current) => ({ ...current, [row.id]: result as AiCountRun }));
                          })
                          .catch((error: Error) =>
                            setRowFastErrorMessages((current) => ({ ...current, [row.id]: error.message }))
                          );

                        countInventoryRowFromImage(row.id, file, { provider: "count_ml" })
                          .then((result) => {
                            setRowFinalSuggestions((current) => ({ ...current, [row.id]: result as AiCountRun }));
                          })
                          .catch((error: Error) =>
                            setRowFinalErrorMessages((current) => ({ ...current, [row.id]: error.message }))
                          );
                      }}
                    />
                    {rowFastSuggestions[row.id] ? (
                      <div className="space-y-3">
                        <DataRow
                          description={`Confidence ${rowFastSuggestions[row.id]?.confidence ?? "-"}`}
                          meta={<StatusPill tone="accent">Fast</StatusPill>}
                          title={`Schnellwert ${rowFastSuggestions[row.id]?.result_count ?? "-"}`}
                        />
                      </div>
                    ) : null}
                    {rowFastErrorMessages[row.id] ? (
                      <p className="rounded-xl border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                        {rowFastErrorMessages[row.id]}
                      </p>
                    ) : null}
                    {rowFinalSuggestions[row.id] ? (
                      <div className="space-y-3">
                        <DataRow
                          description={`Confidence ${rowFinalSuggestions[row.id]?.confidence ?? "-"} · Model ${rowFinalSuggestions[row.id]?.model_version ?? "-"}`}
                          meta={<StatusPill tone="success">Final</StatusPill>}
                          title={`Finalwert ${rowFinalSuggestions[row.id]?.result_count ?? "-"}`}
                        />
                        <button
                          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast disabled:opacity-50"
                          disabled={
                            applyingRowId === row.id ||
                            rowFinalSuggestions[row.id]?.status !== "COMPLETED" ||
                            rowFinalSuggestions[row.id]?.result_count === null ||
                            rowFinalSuggestions[row.id]?.result_count === undefined
                          }
                          onClick={() => {
                            const run = rowFinalSuggestions[row.id];
                            if (!run?.id) {
                              return;
                            }
                            setApplyingRowId(row.id);
                            applyInventoryRowAiCountRun(row.id, run.id)
                              .then(async () => {
                                setRowApplyErrorMessages((current) => ({ ...current, [row.id]: null }));
                                setRowFastSuggestions((current) => {
                                  const next = { ...current };
                                  delete next[row.id];
                                  return next;
                                });
                                setRowFinalSuggestions((current) => {
                                  const next = { ...current };
                                  delete next[row.id];
                                  return next;
                                });
                                await invalidate();
                              })
                              .catch((error: Error) =>
                                setRowApplyErrorMessages((current) => ({ ...current, [row.id]: error.message }))
                              )
                              .finally(() => setApplyingRowId(null));
                          }}
                          type="button"
                        >
                          Übernehmen
                        </button>
                      </div>
                    ) : null}
                    {rowFinalErrorMessages[row.id] ? (
                      <p className="rounded-xl border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                        {rowFinalErrorMessages[row.id]}
                      </p>
                    ) : null}
                    {rowApplyErrorMessages[row.id] ? (
                      <p className="rounded-xl border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                        {rowApplyErrorMessages[row.id]}
                      </p>
                    ) : null}
                  </SectionCard>
                ) : (
                  <div className="rounded-xl border border-border bg-surface-strong p-4 text-sm text-ink/68">
                    {canEditInventory
                      ? "Nach der Finalisierung sind weitere KI-Vorschläge gesperrt."
                      : "KI-Vorschläge sind nur für Nutzer mit Bearbeitungsrechten verfügbar."}
                  </div>
                )}
              </div>
              {row.note ? (
                <div className="mt-4 rounded-xl border border-border bg-surface-strong px-4 py-3 text-sm text-ink/72">
                  Notiz: {row.note}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </SectionCard>
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
