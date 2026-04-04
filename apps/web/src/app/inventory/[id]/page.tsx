"use client";

import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { InventoryRowEditor } from "@/components/inventory/inventory-row-editor";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { PageHeader } from "@/components/ui/page-header";
import {
  addInventoryRows,
  countInventoryRowFromImage,
  finalizeInventorySession,
  updateInventoryRow
} from "@/features/inventory/api";
import { useInventorySession } from "@/features/inventory/hooks";
import { useItems } from "@/features/items/hooks";

export default function InventoryDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data } = useInventorySession(params.id);
  const { data: items } = useItems();
  const [selectedItemId, setSelectedItemId] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rowSuggestions, setRowSuggestions] = useState<Record<string, { result_count?: number | null; confidence?: number | null }>>({});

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

  if (!data) {
    return <p>Lade Inventur...</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        description={`Status: ${data.status}`}
        action={
          <ConfirmAction
            label="Finalize"
            onConfirm={() => {
              if (window.confirm("Inventur wirklich finalisieren?")) {
                finalizeMutation.mutate();
              }
            }}
          />
        }
      />
      {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      {data.status !== "FINALIZED" ? (
        <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel">
          <div className="flex flex-col gap-3 md:flex-row">
            <select
              className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-none"
              onChange={(event) => setSelectedItemId(event.target.value)}
              value={selectedItemId}
            >
              <option value="">Artikel fuer Row waehlen</option>
              {(items ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <button
              className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={!selectedItemId || addRowMutation.isPending}
              onClick={() => addRowMutation.mutate(selectedItemId)}
              type="button"
            >
              Row hinzufuegen
            </button>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4">
        {data.rows.map((row) => (
          <div className="rounded-3xl border border-border bg-white/90 p-5 shadow-panel" key={row.id}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{row.item_name}</h2>
                <p className="text-sm text-ink/70">
                  Erwartet {row.expected_stock ?? "-"} | Gezaehlt {row.counted_stock ?? "-"} | Delta {row.delta ?? "-"}
                </p>
              </div>
              <p className="text-sm font-medium">{row.status}</p>
            </div>
            <InventoryRowEditor
              onSubmit={async (values) => {
                try {
                  await updateInventoryRow(row.id, values);
                  setErrorMessage(null);
                  await invalidate();
                } catch (error) {
                  setErrorMessage(error instanceof Error ? error.message : "Row konnte nicht gespeichert werden.");
                }
              }}
            />
            {data.status !== "FINALIZED" ? (
              <div className="mt-4 space-y-2">
                <UploadDropzone
                  label="AI-Zaehlevorschlag fuer diese Row"
                  onFile={(file) => {
                    countInventoryRowFromImage(row.id, file)
                      .then((result) => {
                        const payload = result as { result_count?: number | null; confidence?: number | null };
                        setRowSuggestions((current) => ({ ...current, [row.id]: payload }));
                      })
                      .catch((error: Error) => setErrorMessage(error.message));
                  }}
                />
                {rowSuggestions[row.id] ? (
                  <p className="text-sm text-ink/70">
                    AI-Vorschlag: {rowSuggestions[row.id]?.result_count ?? "-"} (Confidence {rowSuggestions[row.id]?.confidence ?? "-"})
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
